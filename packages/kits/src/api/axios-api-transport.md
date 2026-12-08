# axios-api-transport.ts

Layer: kit `api-client`, client (browser). The `ApiTransport` for projects that use axios, and
the only file of the kit that imports axios. It is optional: `BaseApiService` defaults to
`FetchApiTransport` and never imports this file, so a project without axios leaves it out. A
project that wants it passes one in:

```ts
export class NotesApiService extends BaseApiService {
  constructor() {
    super(new AxiosApiTransport())
  }
}
```

## `AxiosApiTransportOptions`

How to build the transport.

```ts
interface AxiosApiTransportOptions {
  readonly adapter?: AxiosAdapter
}
```

- `adapter`: replaces the network with a function, for tests.

## `AxiosApiTransport`

Sends a call with axios, the cookie included. Every body is asked for as bytes and no status
throws, so a success, an error envelope and a gateway page all reach the reader the same way,
in the browser and in node.

```ts
class AxiosApiTransport implements ApiTransport {
  constructor(options?: AxiosApiTransportOptions)
  send(request: ApiTransportRequest): Promise<ApiTransportOutcome>
  static classify(cause: unknown): "timeout" | "network" | "aborted" | "unexpected"
  static bytes(data: unknown): Uint8Array<ArrayBuffer>
  static timeout(timeoutMs: number | undefined): number
}
```

- `constructor(options)`: creates one axios instance with:
  - `withCredentials: true`, so cookies are sent, also cross-origin;
  - `responseType: "arraybuffer"`, so every body arrives as bytes: the same bytes in the browser
    (an `ArrayBuffer` from XHR) and in node (a `Buffer`), for every status. Asking for a `blob`
    would not work in node, and would put an error envelope inside a `Blob` that has to be read
    asynchronously;
  - `validateStatus: () => true`, so an error status resolves like any other answer and its body
    goes through the same reader;
  - `transitional.clarifyTimeoutError: true`, so a timeout has its own code (`ETIMEDOUT`) and is
    not confused with a cancelled request.
  - `options`: an `AxiosApiTransportOptions`; optional.
- `send(request)`: sends `method`, `url`, `body` (as axios `data`), `headers` with `Accept` set
  to `request.accept`, `timeoutMs` (through `timeout`) and `signal`. Resolves with
  `{ kind: "response", … }` for any status, or with the kind `classify` gives. It never rejects.
  - `request`: the call and its `accept`.
- `classify(cause)`: reads only an axios error's `code`, never its message or its response.
  - `cause`: what axios threw.

  | Code                              | Kind         | When                                               |
  | --------------------------------- | ------------ | -------------------------------------------------- |
  | `ETIMEDOUT`                       | `timeout`    | `timeoutMs` passed                                 |
  | `ERR_CANCELED`                    | `aborted`    | the `signal` was aborted                           |
  | `ECONNABORTED`                    | `aborted`    | the browser cancelled the request before an answer |
  | `ERR_NETWORK`                     | `network`    | offline, DNS, CORS, connection refused (XHR)       |
  | anything else, or not axios's own | `unexpected` |                                                    |

  In node a refused connection has the code `ECONNREFUSED`, which is `unexpected`; in the
  browser it is `ERR_NETWORK`.

  A navigation while a call is in flight does not always give `aborted`. WebKit reports
  `network`. Firefox, once the headers have arrived, ends the request with its real status and
  no bytes, so it reaches the reader as an empty response: `envelope`, `json` and `binary`
  refuse it as `invalid` / `body`, and `text` returns an empty string.

- `bytes(data)`: a copy of an `ArrayBuffer` or of any typed-array view, over its own buffer (a
  node `Buffer` may share a pool with other data). Anything else, such as `null` for an empty
  body, is zero bytes.
  - `data`: what axios gave as the body.
- `timeout(timeoutMs)`: the value given to axios: whole milliseconds, or 0 (no timeout) when
  left out or not a positive finite number. A bad value would otherwise mean no timeout in a
  browser and an uncaught error in node.
  - `timeoutMs`: from the request.

## Security

- The response body is passed on as bytes and interpreted only by an `ApiReader`; this class
  never parses, logs or stores it.
- A failure is reduced to one of four words. The error's message, config and response are
  dropped.

## Tests

`axios-api-transport.test.ts`: the config axios receives (bytes, cookie, no status throws,
timeout code, JSON and `FormData` bodies, a `DELETE` body, `Accept` precedence), the timeout
values, responses of success and error statuses, `bytes` over every input form, the code table,
an already-aborted signal, and four cases over a real loopback socket with the node adapter
(exact binary bytes, a 502 page as a response, JSON on the wire for `POST` and `DELETE`, a
timeout). The XHR adapter itself is not run by the unit tests (there is no browser).
