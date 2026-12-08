import { z } from "zod/v4"
import { Result } from "../result"
import type { ApiFailure } from "./api-failure"
import type { ApiTransportResponse } from "./api-transport"

export interface ApiTextOptions<D = never> {
  readonly contentTypes?: readonly string[]
  readonly maxBytes?: number
  readonly error?: z.ZodType<D>
}

export interface ApiBinaryOptions<D = never> {
  readonly contentTypes: readonly string[]
  readonly maxBytes?: number
  readonly error?: z.ZodType<D>
}

export abstract class ApiReader<T, D = never> {
  static readonly MAX_BINARY_BYTES = 25 * 1024 * 1024
  static readonly MAX_TEXT_BYTES = 5 * 1024 * 1024
  static readonly MAX_ERROR_BYTES = 64 * 1024

  static readonly JSON_ACCEPT = "application/json, text/plain, */*"

  static readonly ENVELOPE_ERROR: z.ZodType<string> = z
    .object({ isOk: z.literal(false), isError: z.literal(true), error: z.string() })
    .transform((envelope) => envelope.error)

  static envelope<T>(data: z.ZodType<T>): ApiReader<T, string>
  static envelope<T, D>(data: z.ZodType<T>, error: z.ZodType<D>): ApiReader<T, D>
  static envelope(
    data: z.ZodType<unknown>,
    error: z.ZodType<unknown> = z.string(),
  ): ApiReader<unknown, unknown> {
    return new EnvelopeReader(data, error)
  }

  static json<T, D = never>(data: z.ZodType<T>, error?: z.ZodType<D>): ApiReader<T, D> {
    return new JsonReader(data, error)
  }

  static text<D = never>(options: ApiTextOptions<D> = {}): ApiReader<string, D> {
    return new TextReader(options)
  }

  static binary<D = never>(options: ApiBinaryOptions<D>): ApiReader<Blob, D> {
    return new BinaryReader(options)
  }

  abstract readonly accept: string
  abstract read(response: ApiTransportResponse): Result<T, ApiFailure<D>>

  protected static isSuccess(status: number): boolean {
    return status >= 200 && status < 300
  }

  protected static parseJson(bytes: Uint8Array, maxBytes: number): unknown {
    if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) return undefined
    try {
      return JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      return undefined
    }
  }

  protected static mediaType(response: ApiTransportResponse): string {
    const header = response.headers.get("content-type") ?? ""
    return (header.split(";")[0] ?? "").trim().toLowerCase()
  }

  protected static allows(mediaType: string, allowed: readonly string[]): boolean {
    return allowed.some((entry) => {
      const wanted = entry.trim().toLowerCase()
      return wanted.endsWith("/*")
        ? mediaType.startsWith(wanted.slice(0, -1))
        : mediaType === wanted
    })
  }

  protected static invalid<D>(
    response: ApiTransportResponse,
    reason: "body" | "content-type" | "too-large",
  ): ApiFailure<D> {
    return { kind: "invalid", status: response.status, reason }
  }

  protected static rejected<D>(
    response: ApiTransportResponse,
    error: z.ZodType<D> | undefined,
  ): ApiFailure<D> {
    if (!error) return { kind: "rejected", status: response.status, detail: undefined }
    const detail = error.safeParse(ApiReader.parseJson(response.bytes, ApiReader.MAX_ERROR_BYTES))
    return {
      kind: "rejected",
      status: response.status,
      detail: detail.success ? detail.data : undefined,
    }
  }
}

class EnvelopeReader<T, D> extends ApiReader<T, D> {
  private static readonly MALFORMED = Symbol("malformed envelope")

  readonly accept = ApiReader.JSON_ACCEPT
  private readonly data: z.ZodType<T>
  private readonly error: z.ZodType<D>

  constructor(data: z.ZodType<T>, error: z.ZodType<D>) {
    super()
    this.data = data
    this.error = error
  }

  read(response: ApiTransportResponse): Result<T, ApiFailure<D>> {
    const { status } = response
    const success = ApiReader.isSuccess(status)
    const raw = ApiReader.parseJson(response.bytes, success ? Infinity : ApiReader.MAX_ERROR_BYTES)
    const envelope = Result.parse(z.unknown(), z.unknown(), raw, EnvelopeReader.MALFORMED)
    return envelope.match<Result<T, ApiFailure<D>>>({
      ok: (data) => {
        if (!success) return Result.error({ kind: "rejected", status, detail: undefined })
        const parsed = this.data.safeParse(data)
        return parsed.success
          ? Result.ok(parsed.data)
          : Result.error(ApiReader.invalid(response, "body"))
      },
      error: (error) => {
        if (error === EnvelopeReader.MALFORMED) {
          return Result.error(
            success
              ? ApiReader.invalid(response, "body")
              : { kind: "rejected", status, detail: undefined },
          )
        }
        const detail = this.error.safeParse(error)
        return Result.error({
          kind: "rejected",
          status,
          detail: detail.success ? detail.data : undefined,
        })
      },
    })
  }
}

class JsonReader<T, D> extends ApiReader<T, D> {
  readonly accept = ApiReader.JSON_ACCEPT
  private readonly data: z.ZodType<T>
  private readonly error: z.ZodType<D> | undefined

  constructor(data: z.ZodType<T>, error: z.ZodType<D> | undefined) {
    super()
    this.data = data
    this.error = error
  }

  read(response: ApiTransportResponse): Result<T, ApiFailure<D>> {
    if (!ApiReader.isSuccess(response.status)) {
      return Result.error(ApiReader.rejected(response, this.error))
    }
    const raw = ApiReader.parseJson(response.bytes, Infinity)
    if (raw === undefined) return Result.error(ApiReader.invalid(response, "body"))
    const data = this.data.safeParse(raw)
    return data.success ? Result.ok(data.data) : Result.error(ApiReader.invalid(response, "body"))
  }
}

class TextReader<D> extends ApiReader<string, D> {
  private static readonly DEFAULT_TYPES: readonly string[] = ["text/plain"]

  readonly accept: string
  private readonly contentTypes: readonly string[]
  private readonly maxBytes: number
  private readonly error: z.ZodType<D> | undefined

  constructor(options: ApiTextOptions<D>) {
    super()
    this.contentTypes = options.contentTypes ?? TextReader.DEFAULT_TYPES
    this.maxBytes = options.maxBytes ?? ApiReader.MAX_TEXT_BYTES
    this.error = options.error
    this.accept = [...this.contentTypes, "application/json"].join(", ")
  }

  read(response: ApiTransportResponse): Result<string, ApiFailure<D>> {
    if (!ApiReader.isSuccess(response.status)) {
      return Result.error(ApiReader.rejected(response, this.error))
    }
    if (!ApiReader.allows(ApiReader.mediaType(response), this.contentTypes)) {
      return Result.error(ApiReader.invalid(response, "content-type"))
    }
    if (response.bytes.byteLength > this.maxBytes) {
      return Result.error(ApiReader.invalid(response, "too-large"))
    }
    return Result.try(
      () => new TextDecoder("utf-8", { fatal: true }).decode(response.bytes),
      () => ApiReader.invalid<D>(response, "body"),
    )
  }
}

class BinaryReader<D> extends ApiReader<Blob, D> {
  readonly accept: string
  private readonly contentTypes: readonly string[]
  private readonly maxBytes: number
  private readonly error: z.ZodType<D> | undefined

  constructor(options: ApiBinaryOptions<D>) {
    super()
    this.contentTypes = options.contentTypes
    this.maxBytes = options.maxBytes ?? ApiReader.MAX_BINARY_BYTES
    this.error = options.error
    this.accept = [...this.contentTypes, "application/json"].join(", ")
  }

  read(response: ApiTransportResponse): Result<Blob, ApiFailure<D>> {
    if (!ApiReader.isSuccess(response.status)) {
      return Result.error(ApiReader.rejected(response, this.error))
    }
    const mediaType = ApiReader.mediaType(response)
    if (!ApiReader.allows(mediaType, this.contentTypes)) {
      return Result.error(ApiReader.invalid(response, "content-type"))
    }
    if (response.bytes.byteLength === 0) return Result.error(ApiReader.invalid(response, "body"))
    if (response.bytes.byteLength > this.maxBytes) {
      return Result.error(ApiReader.invalid(response, "too-large"))
    }
    return Result.ok(new Blob([response.bytes], { type: mediaType }))
  }
}
