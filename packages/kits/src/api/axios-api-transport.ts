import axios, { AxiosHeaders, type AxiosAdapter, type AxiosInstance } from "axios"
import type {
  ApiHeaders,
  ApiTransport,
  ApiTransportOutcome,
  ApiTransportRequest,
} from "./api-transport"

export interface AxiosApiTransportOptions {
  readonly adapter?: AxiosAdapter
}

export class AxiosApiTransport implements ApiTransport {
  private readonly axios: AxiosInstance

  constructor(options: AxiosApiTransportOptions = {}) {
    this.axios = axios.create({
      withCredentials: true,
      responseType: "arraybuffer",
      validateStatus: () => true,
      transitional: { clarifyTimeoutError: true },
      ...(options.adapter ? { adapter: options.adapter } : {}),
    })
  }

  async send(request: ApiTransportRequest): Promise<ApiTransportOutcome> {
    try {
      const response = await this.axios.request<unknown>({
        method: request.method,
        url: request.url,
        data: request.body,
        headers: { ...request.headers, Accept: request.accept },
        timeout: AxiosApiTransport.timeout(request.timeoutMs),
        signal: request.signal,
      })
      return {
        kind: "response",
        response: {
          status: response.status,
          headers: AxiosApiTransport.headers(response.headers),
          bytes: AxiosApiTransport.bytes(response.data),
        },
      }
    } catch (cause) {
      return { kind: AxiosApiTransport.classify(cause) }
    }
  }

  static classify(cause: unknown): "timeout" | "network" | "aborted" | "unexpected" {
    if (!axios.isAxiosError(cause)) return "unexpected"
    if (cause.code === "ETIMEDOUT") return "timeout"
    if (cause.code === "ERR_CANCELED" || cause.code === "ECONNABORTED") return "aborted"
    if (cause.code === "ERR_NETWORK") return "network"
    return "unexpected"
  }

  static bytes(data: unknown): Uint8Array<ArrayBuffer> {
    if (data instanceof ArrayBuffer) return new Uint8Array(data.slice(0))
    if (ArrayBuffer.isView(data)) {
      const copy = new Uint8Array(data.byteLength)
      copy.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      return copy
    }
    return new Uint8Array(0)
  }

  static timeout(timeoutMs: number | undefined): number {
    return timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.ceil(timeoutMs)
      : 0
  }

  private static headers(raw: unknown): ApiHeaders {
    const received = AxiosHeaders.from(raw as Record<string, string>)
    return {
      get: (name) => {
        const value = received.get(name)
        return typeof value === "string" ? value : undefined
      },
    }
  }
}
