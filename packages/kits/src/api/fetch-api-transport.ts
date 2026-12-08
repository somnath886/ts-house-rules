import type {
  ApiHeaders,
  ApiTransport,
  ApiTransportOutcome,
  ApiTransportRequest,
} from "./api-transport"

export type FetchApiTransportOptions = {
  readonly fetch?: typeof fetch
  readonly credentials?: RequestCredentials
}

export class FetchApiTransport implements ApiTransport {
  static readonly MAX_TIMEOUT_MS = 2_147_483_647

  private readonly fetch: typeof fetch | undefined
  private readonly credentials: RequestCredentials

  constructor(options: FetchApiTransportOptions = {}) {
    this.fetch = options.fetch
    this.credentials = options.credentials ?? "same-origin"
  }

  async send(request: ApiTransportRequest): Promise<ApiTransportOutcome> {
    if (request.signal?.aborted === true) return { kind: "aborted" }
    const run = this.fetch ?? globalThis.fetch
    const controller = new AbortController()
    const init = FetchApiTransport.init(request, this.credentials, controller.signal)
    if (init === undefined || typeof run !== "function") return { kind: "unexpected" }
    const clock = { timedOut: false }
    const timeoutMs = FetchApiTransport.timeout(request.timeoutMs)
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            clock.timedOut = true
            controller.abort()
          }, timeoutMs)
        : undefined
    const unfollow = FetchApiTransport.follow(request.signal, controller)
    try {
      const response = await run(request.url, init)
      const bytes = new Uint8Array(await response.arrayBuffer())
      return {
        kind: "response",
        response: {
          status: response.status,
          headers: FetchApiTransport.headers(response.headers),
          bytes,
        },
      }
    } catch (cause) {
      return { kind: FetchApiTransport.classify(cause, clock.timedOut, controller.signal.aborted) }
    } finally {
      if (timer !== undefined) clearTimeout(timer)
      unfollow()
    }
  }

  static classify(
    cause: unknown,
    timedOut: boolean,
    aborted: boolean,
  ): "timeout" | "network" | "aborted" | "unexpected" {
    if (timedOut) return "timeout"
    if (aborted) return "aborted"
    if (cause instanceof TypeError) return "network"
    return "unexpected"
  }

  static timeout(timeoutMs: number | undefined): number {
    return timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.min(Math.ceil(timeoutMs), FetchApiTransport.MAX_TIMEOUT_MS)
      : 0
  }

  static isRaw(body: unknown): boolean {
    return (
      typeof body === "string" ||
      (typeof FormData !== "undefined" && body instanceof FormData) ||
      (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) ||
      (typeof Blob !== "undefined" && body instanceof Blob) ||
      body instanceof ArrayBuffer ||
      ArrayBuffer.isView(body)
    )
  }

  static isJson(body: unknown): boolean {
    return body !== undefined && !FetchApiTransport.isRaw(body)
  }

  static body(body: unknown): BodyInit | undefined {
    if (body === undefined) return undefined
    if (FetchApiTransport.isRaw(body)) return body as BodyInit
    return JSON.stringify(body)
  }

  static init(
    request: ApiTransportRequest,
    credentials: RequestCredentials,
    signal: AbortSignal,
  ): RequestInit | undefined {
    if (request.method === "GET" && request.body !== undefined) return undefined
    try {
      const headers = new Headers(request.headers)
      if (FetchApiTransport.isJson(request.body) && !headers.has("content-type")) {
        headers.set("content-type", "application/json")
      }
      headers.set("accept", request.accept)
      return {
        method: request.method,
        headers,
        body: FetchApiTransport.body(request.body),
        credentials,
        signal,
      }
    } catch {
      return undefined
    }
  }

  static follow(signal: AbortSignal | undefined, controller: AbortController): () => void {
    if (signal === undefined) return () => undefined
    const abort = () => controller.abort()
    if (signal.aborted) abort()
    signal.addEventListener("abort", abort, { once: true })
    return () => signal.removeEventListener("abort", abort)
  }

  static headers(received: Headers): ApiHeaders {
    const copied = new Map<string, string>()
    received.forEach((value, name) => copied.set(name.toLowerCase(), value))
    return { get: (name) => copied.get(name.toLowerCase()) }
  }
}
