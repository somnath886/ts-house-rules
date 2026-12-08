# fetch-api-transport.ts

Layer: kit `api-client`, client (browser). The default `ApiTransport` of `BaseApiService`, on
the platform's `fetch`, with no dependencies. It keeps the contract of `AxiosApiTransport`: any
status is a response whose body is raw bytes, and every failure is one word.

```ts
new FetchApiTransport() // the global fetch, same-origin cookies
new FetchApiTransport({ credentials: "include" }) // cookies to another origin too
new FetchApiTransport({ fetch: fakeFetch }) // tests
```

## `FetchApiTransportOptions`

How to build the transport.

```ts
type FetchApiTransportOptions = {
  readonly fetch?: typeof fetch
  readonly credentials?: RequestCredentials
}
```

- `fetch`: the function to call instead of `globalThis.fetch`, for tests or a wrapped fetch.
  Left out, `globalThis.fetch` is looked up at each send, so a fetch stubbed after the
  transport was built is still used.
- `credentials`: the `credentials` of every request; default `"same-origin"`, so the session
  cookie of the page's own origin is sent.

## `FetchApiTransport`

Sends a call with `fetch`. It never rejects: every answer, of any status, is a response, and
every failure an outcome kind.

```ts
class FetchApiTransport implements ApiTransport {
  static readonly MAX_TIMEOUT_MS: 2147483647
  constructor(options?: FetchApiTransportOptions)
  send(request: ApiTransportRequest): Promise<ApiTransportOutcome>
  static classify(
    cause: unknown,
    timedOut: boolean,
    aborted: boolean,
  ): "timeout" | "network" | "aborted" | "unexpected"
  static timeout(timeoutMs: number | undefined): number
  static isRaw(body: unknown): boolean
  static isJson(body: unknown): boolean
  static body(body: unknown): BodyInit | undefined
  static init(
    request: ApiTransportRequest,
    credentials: RequestCredentials,
    signal: AbortSignal,
  ): RequestInit | undefined
  static follow(signal: AbortSignal | undefined, controller: AbortController): () => void
  static headers(received: Headers): ApiHeaders
}
```

- `MAX_TIMEOUT_MS`: the longest timer `setTimeout` keeps (about 24.8 days); a longer timeout is
  cut to it, since a longer delay fires at once in browsers and in node.
- `constructor(options)`: keeps the options.
  - `options`: a `FetchApiTransportOptions`; optional.
- `send(request)`: in order:
  1. a `signal` that is already aborted gives `aborted`, and `fetch` is not called;
  2. a request that cannot be built (see `init`), or no `fetch` function at all, gives
     `unexpected`, and nothing is sent;
  3. `fetch(url, init)` runs under its own `AbortController`. With a timeout, a timer aborts it
     after `timeout(timeoutMs)` ms; the caller's `signal` aborts it too (`follow`). The timer
     runs until the body has been read, so it covers a slow body as well as slow headers;
  4. the answer, of any status, is `{ kind: "response" }` with its status, its headers (`headers`)
     and its body as a new `Uint8Array` over the `ArrayBuffer` that `arrayBuffer()` returns;
  5. a throw or a rejection, from `fetch` or from reading the body, is the kind `classify` gives.

  The timer is always cleared and the listener on the caller's `signal` always removed, on
  every path.
  - `request`: the call and its `accept`.

- `classify(cause, timedOut, aborted)`: our own timeout fired gives `timeout`; else the
  controller was aborted (only the caller's `signal` can do that then) gives `aborted`; else a
  `TypeError`, which is how `fetch` reports a network failure (offline, DNS, CORS, a refused
  connection, a body cut off), gives `network`; anything else `unexpected`. Only the type of the
  error is read, never its message. An `AbortError` that neither the timer nor the caller caused
  is `unexpected`.
  - `cause`: what was thrown.
  - `timedOut`: whether the timer fired.
  - `aborted`: whether the transport's controller was aborted.
- `timeout(timeoutMs)`: whole milliseconds (`Math.ceil`), at most `MAX_TIMEOUT_MS`, or 0 (no
  timeout) when left out or not a positive finite number.
  - `timeoutMs`: from the request.
- `isRaw(body)`: whether `fetch` sends the body as it is: a string, `FormData`,
  `URLSearchParams`, `Blob`, `ArrayBuffer` or typed-array view.
  - `body`: the request body.
- `isJson(body)`: whether the body is sent as JSON: anything present that is not raw (an object,
  an array, `null`, a number, a boolean).
  - `body`: the request body.
- `body(body)`: what `fetch` gets: nothing for `undefined`, a raw body as it is, anything else
  `JSON.stringify`ed. A `ReadableStream` is not a raw body here (`fetch` would need
  `duplex: "half"` for it); send a `Blob` instead.
  - `body`: the request body.
- `init(request, credentials, signal)`: the `RequestInit`: the method, the headers (the
  request's, then `content-type: application/json` for a JSON body unless the caller set a
  content type, then `accept` set to `request.accept`, which wins over the caller's), the body,
  the credentials and the signal. `undefined` when the request cannot be sent: a `GET` with a
  body (which `fetch` refuses), an invalid header name or value, or a body `JSON.stringify`
  throws on (a `BigInt`, a cycle).
  - `request`: the call and its `accept`.
  - `credentials`: from the options.
  - `signal`: the transport's own controller's signal.
- `follow(signal, controller)`: aborts `controller` when `signal` aborts (at once if it already
  has), and returns the function that stops following. It does not use `AbortSignal.any`, so it
  works on older browsers.
  - `signal`: the caller's signal, or `undefined` (then nothing is followed).
  - `controller`: the transport's own controller.
- `headers(received)`: a copy of the response headers whose `get` ignores case and never
  throws.
  - `received`: the `Headers` of the response.

Notes:

- `credentials: "same-origin"` differs from `AxiosApiTransport`'s `withCredentials: true`: a
  cross-origin call sends no cookies unless the options say `"include"`.
- `fetch` reports an unparsable URL (in node, any relative URL) as a `TypeError`, so it comes out
  as `network`.
- A navigation while a call is in flight may abort it (`aborted` only when the caller's signal
  did, otherwise `unexpected` or `network`, depending on the browser).

## Security

- The response body is passed on as bytes and interpreted only by an `ApiReader`; this class
  never parses, logs or stores it.
- A failure is reduced to one of four words. The error's message and stack are dropped.

## Tests

`fetch-api-transport.test.ts`, with an injected fake `fetch` (no network): the request `fetch`
receives (method, URL, credentials default and option, `Accept` precedence, caller headers and
content type kept, JSON for objects, arrays and a `DELETE` body, `FormData`, `URLSearchParams`,
`Blob`, `ArrayBuffer`, typed array and string passed as they are, no body), a `GET` with a body
and an unbuildable request refused without a call; the global `fetch` looked up at send time and
a missing one; statuses 200 to 502 as responses with their bodies, headers in any case, the bytes
over a buffer of their own, an empty body; the timeout values, a timeout under fake timers at
the rounded-up millisecond, a timeout while reading the body, no timer without a timeout, the
timer cleared after a success and a failure; an already-aborted signal (no call), an abort
during the call, a `TypeError` from `fetch` and from the body as `network`, other throws as
`unexpected` with nothing of them kept; the `classify` table; and the helpers.
