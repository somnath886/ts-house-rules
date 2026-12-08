# base.ts

Layer: kit `api-client`, client (browser). Base class of the browser API services. A service
method describes a call (`ApiRequest`) and says how to read the answer (`ApiReader`): enveloped
JSON, plain JSON, text or binary. Nothing here throws or rejects.

```ts
export class NotesApiService extends BaseApiService {
  // Enveloped JSON. The error is a sentence: the server's, or the default.
  async createNote(title: string) {
    return this.envelope({ method: "POST", url: "/api/notes", body: { title } }, NoteSchema)
  }

  // Binary. The error says what went wrong, and the caller picks the words.
  async exportNote(id: string) {
    return this.send(
      { method: "GET", url: `/api/notes/${encodeURIComponent(id)}/export`, timeoutMs: 30_000 },
      ApiReader.binary({ contentTypes: ["application/pdf"] }),
    )
  }
}

export const notesApi = new NotesApiService()
```

## `BaseApiService`

Sends calls through a transport and reads the answers with readers.

```ts
class BaseApiService {
  constructor(transport?: ApiTransport)
  protected send<T, D>(request: ApiRequest, reader: ApiReader<T, D>): AsyncResult<T, ApiFailure<D>>
  protected envelope<T>(request: ApiRequest, data: z.ZodType<T>): AsyncResult<T, string>
}
```

- `constructor(transport)`: takes the transport that sends the bytes; the default is a new
  `FetchApiTransport` (the global `fetch`, same-origin cookies). A project on axios passes an
  `AxiosApiTransport`; tests pass a `FakeApiTransport`. A subclass needs no constructor of its
  own.
  - `transport`: an `ApiTransport`; optional.
- `send(request, reader)` (protected): sends `request` with the reader's `Accept` and reads the
  answer with the reader. Use it with `ApiReader.json`, `ApiReader.text`, `ApiReader.binary`, or
  `ApiReader.envelope` when the caller needs to branch on the failure. The error is an
  `ApiFailure` (`api-failure.ts`).
  - `request`: the call.
  - `reader`: how to ask for and read the body.
- `envelope(request, data)` (protected): `send` with `ApiReader.envelope(data)`, and the failure
  turned into a sentence with `ApiFailures.message`: the string the server put in its error
  envelope, or `ApiFailures.DEFAULT_MESSAGE`. This is what most methods use, and what their
  callers pass to a toast.
  - `request`: the call.
  - `data`: reads the data of an ok envelope.

Both return an `AsyncResult`, so a method can chain before returning (`.map(…)`,
`.mapError(…)`). A service method is `async`, so what its callers get is a
`Promise<Result<T, E>>`, read with `isOk()`, `unwrap()`, `unwrapError()` or `match`.

Failure modes: neither method throws or rejects. A transport that rejects, throws or resolves
with something that is not an outcome, and a reader that throws, become
`{ kind: "unexpected" }`.

## Security

- A body is only read through the call's reader, so a gateway's HTML page or an unexpected
  error shape becomes a failure with no detail, and `envelope` shows the fixed default sentence
  for it. See `api-reader.md`.
- The sentence in an error envelope is trusted as the server wrote it. Servers must not put
  upstream text there; this class cannot tell.
- `ApiRequest` has no query-parameter field. Values the user supplied go in `body`, not in the
  URL.
- Nothing is logged.

## Tests

`base.test.ts`, with every service built on a `FakeApiTransport`: the result types of `send`,
`envelope` and of `async` service methods, and their fit with a plain
`{ isOk, unwrap, unwrapError }` shape; the request handed to the transport; binary, text and
plain JSON through a probe service; every outcome kind; the never-rejects rule against a
rejecting transport, a throwing transport, an exhausted fake, a transport that resolves with a
non-outcome and a throwing reader; that nothing is logged; `envelope`'s sentence for an error
envelope and `ApiFailures.DEFAULT_MESSAGE` for nine hostile or missing answers; and the default
`FetchApiTransport` sending through a stubbed global `fetch` with same-origin credentials.
