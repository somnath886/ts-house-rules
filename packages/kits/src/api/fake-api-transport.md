# fake-api-transport.ts

Layer: kit `api-client`, client (browser). A scripted stand-in for the transport, so a service
built on `BaseApiService` is tested with no network, no `fetch` stub and no axios mock. It ships
with the kit so a project's own service tests can use it; nothing in the kit's runtime imports
it.

```ts
const transport = new FakeApiTransport(FakeApiTransport.ok({ id: "n1", title: "First" }))
const result = await new NotesApiService(transport).getNote("n1")
expect(result.unwrap()).toEqual({ id: "n1", title: "First" })
expect(transport.requests).toEqual([
  { method: "GET", url: "/api/notes/n1", accept: "application/json, text/plain, */*" },
])
```

## `FakeApiTransport`

Records every request and answers with the next outcome it was given.

```ts
class FakeApiTransport implements ApiTransport {
  readonly requests: ApiTransportRequest[]
  constructor(...outcomes: ApiTransportOutcome[])
  send(request: ApiTransportRequest): Promise<ApiTransportOutcome>
  static bytes(
    status: number,
    contentType: string,
    bytes: Uint8Array<ArrayBuffer>,
    extraHeaders?: Record<string, string>,
  ): ApiTransportOutcome
  static text(status: number, contentType: string, text: string): ApiTransportOutcome
  static json(status: number, value: unknown): ApiTransportOutcome
  static ok(data: unknown, status?: number): ApiTransportOutcome
  static error(error: unknown, status?: number): ApiTransportOutcome
}
```

- `requests`: every request `send` received, in order.
- `constructor(outcomes)`: the script.
  - `outcomes`: the outcomes to answer with, in order, as separate arguments.
- `send(request)`: records the request in `requests` and resolves with the next scripted
  outcome. With none left it rejects with `"FakeApiTransport: no scripted outcome left"`, which
  `BaseApiService` turns into an `unexpected` failure; use that to test the never-rejects rule.
  - `request`: the call.
- `bytes(status, contentType, bytes, extraHeaders)`: a `response` outcome of any status with
  these exact bytes (the same array, not a copy). Header lookups ignore case; an extra
  `Content-Type` replaces `contentType`.
  - `status`: the HTTP status.
  - `contentType`: the `content-type` header.
  - `bytes`: the body.
  - `extraHeaders`: more response headers; optional.
- `text(status, contentType, text)`: `bytes` with the text encoded as UTF-8.
  - `status`: the HTTP status.
  - `contentType`: the `content-type` header.
  - `text`: the body.
- `json(status, value)`: `text` with `JSON.stringify(value)` as `application/json`.
  - `status`: the HTTP status.
  - `value`: the value to serialise.
- `ok(data, status)`: the ok envelope `{ isOk: true, isError: false, data }`.
  - `data`: the envelope's data.
  - `status`: default 200.
- `error(error, status)`: the error envelope `{ isOk: false, isError: true, error }`.
  - `error`: the envelope's error.
  - `status`: default 400.

An outcome with no response is written directly: `{ kind: "timeout" }`, `"network"`,
`"aborted"`, `"unexpected"`.

## Tests

`fake-api-transport.test.ts`: the script answered in order with every request recorded, the
rejection once it runs out; `bytes` keeping status, bytes and content type, headers in any case,
extra headers and a replaced content type; `text` as UTF-8; `json`; `ok` and `error` envelopes
with their default and given statuses.
