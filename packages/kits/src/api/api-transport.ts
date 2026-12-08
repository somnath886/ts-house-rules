export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

export interface ApiRequest {
  readonly method: ApiMethod
  readonly url: string
  readonly body?: unknown
  readonly headers?: Readonly<Record<string, string>>
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface ApiTransportRequest extends ApiRequest {
  readonly accept: string
}

export interface ApiHeaders {
  get(name: string): string | undefined
}

export interface ApiTransportResponse {
  readonly status: number
  readonly headers: ApiHeaders
  readonly bytes: Uint8Array<ArrayBuffer>
}

export type ApiTransportOutcome =
  | { readonly kind: "response"; readonly response: ApiTransportResponse }
  | { readonly kind: "timeout" }
  | { readonly kind: "network" }
  | { readonly kind: "aborted" }
  | { readonly kind: "unexpected" }

export interface ApiTransport {
  send(request: ApiTransportRequest): Promise<ApiTransportOutcome>
}
