# api-transport.ts

Layer: kit `api-client`, client (browser). Types only. The narrow seam between the API services
and whatever sends bytes over the network. `BaseApiService` talks to an `ApiTransport`:
`FetchApiTransport` is the default, `AxiosApiTransport` the one for projects that use axios,
and `FakeApiTransport` the one service tests use.

## `ApiMethod`

The HTTP methods a call may use.

```ts
type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
```

## `ApiRequest`

One call, as a service method describes it.

```ts
interface ApiRequest {
  readonly method: ApiMethod
  readonly url: string
  readonly body?: unknown
  readonly headers?: Readonly<Record<string, string>>
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}
```

- `method`: the HTTP method.
- `url`: the address, absolute or relative to the page.
- `body`: an object or array is sent as JSON, a `FormData` as multipart. A string is sent as it
  is, not as JSON. A `DELETE` may carry one; a `GET` may not.
- `headers`: extra request headers.
- `timeoutMs`: no timeout when left out, or when it is not a positive finite number.
- `signal`: aborting it ends the call with an `aborted` outcome.

There is no `params` field on purpose. See Security.

## `ApiTransportRequest`

What the transport receives: the request plus the `Accept` header the call's reader asks for
(`ApiReader.accept`). `accept` wins over an `Accept` in `headers`.

```ts
interface ApiTransportRequest extends ApiRequest {
  readonly accept: string
}
```

- `accept`: the `Accept` header to send.

## `ApiHeaders`

Response headers.

```ts
interface ApiHeaders {
  get(name: string): string | undefined
}
```

- `get(name)`: the header's value, or `undefined`. It ignores the case of `name`.
  - `name`: a header name.

## `ApiTransportResponse`

An answer of any status. The body is always the raw bytes, so one reader path handles a
success, an error envelope and a gateway's HTML page alike.

```ts
interface ApiTransportResponse {
  readonly status: number
  readonly headers: ApiHeaders
  readonly bytes: Uint8Array<ArrayBuffer>
}
```

- `status`: the HTTP status.
- `headers`: the response headers.
- `bytes`: the body, over a buffer of its own.

## `ApiTransportOutcome`

Either an answer, or the reason there is none. An outcome without a response carries nothing
else: no message, no cause.

```ts
type ApiTransportOutcome =
  | { readonly kind: "response"; readonly response: ApiTransportResponse }
  | { readonly kind: "timeout" }
  | { readonly kind: "network" }
  | { readonly kind: "aborted" }
  | { readonly kind: "unexpected" }
```

- `kind`: `response`, or why there is none.
- `response`: the answer, for `response`.

## `ApiTransport`

Sends a request. An error status is a `response`, not a throw.

```ts
interface ApiTransport {
  send(request: ApiTransportRequest): Promise<ApiTransportOutcome>
}
```

- `send(request)`: resolves with an outcome. A transport should not reject; if one does,
  `BaseApiService` reports `unexpected`.
  - `request`: the call and its `accept`.

## Security

- `ApiRequest` has no query-parameter field, so the easy way to send a value is `body`. A value
  the user supplied (a search term, a URL under investigation) must not be written into `url`
  by hand either: URLs end up in access logs, browser history and `Referer` headers. An
  identifier that belongs in the path is encoded with `encodeURIComponent`. That does not
  escape `.` and `..`, and the browser collapses them, so an identifier that could be
  user-supplied must first be checked against its own pattern.
- An outcome that is not a response holds only its kind, so a thrown error's message can never
  travel up to the UI.

## Tests

Types only; exercised through `fetch-api-transport.test.ts`, `axios-api-transport.test.ts`,
`fake-api-transport.test.ts` and `base.test.ts`.
