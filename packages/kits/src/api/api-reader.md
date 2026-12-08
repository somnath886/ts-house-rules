# api-reader.ts

Layer: kit `api-client`, client (browser). How one kind of response body is asked for and read.
No I/O. A service method pairs an `ApiRequest` with a reader:

```ts
ApiReader.envelope(NoteSchema) // { isOk, isError, data | error } JSON
ApiReader.json(NoteListSchema) // JSON that is not an envelope
ApiReader.text({ contentTypes: ["text/csv"] }) // a text file
ApiReader.binary({ contentTypes: ["application/pdf"] }) // a Blob
```

## `ApiTextOptions`

What a text call accepts.

```ts
interface ApiTextOptions<D = never> {
  readonly contentTypes?: readonly string[]
  readonly maxBytes?: number
  readonly error?: z.ZodType<D>
}
```

- `contentTypes`: the media types to accept, exact (`text/csv`) or a whole type (`text/*`).
  Default `["text/plain"]`.
- `maxBytes`: the largest body kept. Default `ApiReader.MAX_TEXT_BYTES`.
- `error`: a schema that reads a detail out of a JSON error body. Without it no error body is
  read.

## `ApiBinaryOptions`

What a binary call accepts. As `ApiTextOptions`, but `contentTypes` is required: a binary call
always says what it expects (`["application/pdf"]`, `["image/png", "image/jpeg"]`).

```ts
interface ApiBinaryOptions<D = never> {
  readonly contentTypes: readonly string[]
  readonly maxBytes?: number
  readonly error?: z.ZodType<D>
}
```

- `contentTypes`: the media types to accept, exact or a whole type (`image/*`).
- `maxBytes`: the largest body kept. Default `ApiReader.MAX_BINARY_BYTES`.
- `error`: a schema that reads a detail out of a JSON error body.

## `ApiReader`

Knows how to ask for one kind of body and how to read it: `T` on success, an `ApiFailure<D>`
otherwise. `T` is what a success gives, `D` the type of a rejection's `detail`. The four
factories are the readers there are. An error body is only ever read through the call's own
error schema, so a gateway page or an unexpected error shape never leaves the reader.

```ts
abstract class ApiReader<T, D = never> {
  static readonly MAX_BINARY_BYTES: number
  static readonly MAX_TEXT_BYTES: number
  static readonly MAX_ERROR_BYTES: number
  static readonly JSON_ACCEPT: "application/json, text/plain, */*"
  static readonly ENVELOPE_ERROR: z.ZodType<string>

  static envelope<T>(data: z.ZodType<T>): ApiReader<T, string>
  static envelope<T, D>(data: z.ZodType<T>, error: z.ZodType<D>): ApiReader<T, D>
  static json<T, D = never>(data: z.ZodType<T>, error?: z.ZodType<D>): ApiReader<T, D>
  static text<D = never>(options?: ApiTextOptions<D>): ApiReader<string, D>
  static binary<D = never>(options: ApiBinaryOptions<D>): ApiReader<Blob, D>

  abstract readonly accept: string
  abstract read(response: ApiTransportResponse): Result<T, ApiFailure<D>>
}
```

- `MAX_BINARY_BYTES`: 25 MiB, the default cap of `binary`.
- `MAX_TEXT_BYTES`: 5 MiB, the default cap of `text`.
- `MAX_ERROR_BYTES`: 64 KiB, the most of an error body ever parsed.
- `JSON_ACCEPT`: the `Accept` of `envelope` and `json`, what axios sends by default.
- `ENVELOPE_ERROR`: an error schema for `json`, `text` and `binary` calls to a server whose
  errors are envelopes: it gives the envelope's string, and reads nothing from any other body.
- `accept`: the `Accept` header the call sends.
- `read(response)`: turns an answer of any status into a `Result`; it does not throw for any
  body.
  - `response`: from the transport.

### `envelope(data, error)`

For servers that answer `{ isOk, isError, data | error }` (the plain form of a `Result`) on
success and on error statuses alike.

- `data`: reads the data of an ok envelope.
- `error`: reads the error of an error envelope; defaults to `z.string()`.

| Answer                                                        | Result                                      |
| ------------------------------------------------------------- | ------------------------------------------- |
| 2xx, ok envelope, `data` passes its schema                    | ok, the schema's output                     |
| 2xx, ok envelope, `data` fails its schema                     | `invalid` / `body`                          |
| 2xx, not an envelope (HTML, empty, other JSON)                | `invalid` / `body`                          |
| any status, error envelope, `error` passes its schema         | `rejected`, `detail` is the schema's output |
| any status, error envelope, `error` fails its schema          | `rejected`, no detail                       |
| error status, not an error envelope (an ok envelope included) | `rejected`, no detail                       |

With `ApiFailures.message` on top (which is what `BaseApiService.envelope` does), every answer
gives what `Result.parse(data, z.string(), body, ApiFailures.DEFAULT_MESSAGE)` would, with three
differences made on purpose. An error status that carries an ok envelope is an error, not data.
On an error status a body over `MAX_ERROR_BYTES` (the whole body, not only its error string) is
not read, so the call gives the default sentence. And a body is decoded as UTF-8 whatever
charset its header declares.

### `json(data, error)`

For JSON that is not an envelope. A 2xx body is read with `data` (`invalid` / `body` when it
does not fit). An empty or non-JSON 2xx body is `invalid` / `body` whatever the schema accepts,
`z.unknown()` and `z.void()` included, so a call with no content needs its own reader. An error
status is `rejected`; its body is read with `error` when one is given, and not at all otherwise.

- `data`: reads a 2xx body.
- `error`: reads an error body; optional.

### `text(options)`

A 2xx body of an allowed media type, decoded as UTF-8, as a string. JSON-looking text stays
text. A media type that is not listed (an HTML page on a 200, a missing header) is `invalid` /
`content-type`; a body over `maxBytes` is `invalid` / `too-large`; bytes that are not UTF-8 are
`invalid` / `body`. The text of an error status is never returned. An empty body is an empty
string: a caller for whom empty is not a valid answer must check (Firefox ends a request
cancelled by a navigation as a 200 with no bytes). A leading byte-order mark is dropped, as
`Response.text()` does; use `binary` to keep a file byte for byte.

- `options`: an `ApiTextOptions`; optional.

### `binary(options)`

A 2xx body of an allowed media type as a `Blob` holding the exact bytes, typed with the media
type the server sent (lower case, parameters dropped). A media type that is not listed is
`invalid` / `content-type`, an empty body `invalid` / `body`, a body over `maxBytes` `invalid` /
`too-large`. The file name is the caller's to choose: `Content-Disposition` is not read.

- `options`: an `ApiBinaryOptions`.

### Shared rules

- **Media types** are compared in lower case with parameters (`; charset=…`) dropped: exactly,
  or by whole type when the entry ends in `/*`. An entry's own case and surrounding spaces do
  not matter. `*/*` is not a whole type and matches nothing.
- **`accept`**: `envelope` and `json` send `JSON_ACCEPT`; `text` and `binary` send their
  content types followed by `application/json`.
- **Error bodies**: on an error status a body is parsed only as JSON, only up to
  `MAX_ERROR_BYTES`, and only through the call's `error` schema. Nothing else from it can reach
  the caller.
- **Size caps** are checked after the body has arrived. They bound what the app keeps, not what
  the browser downloads.

Failure modes: `read` returns an error `Result`; it does not throw for any body. A schema passed
in that throws would be caught by `BaseApiService.send` and reported as `unexpected`.

## Security

- A reader never relays a body. A success is the output of a schema, a decoded text of an
  allowed type, or bytes of an allowed type; a failure holds a status and at most a
  schema-checked detail. A gateway's 502 page, a bare `{ message }` error and an error of an
  unexpected type all come out with no detail.
- `binary` requires an allow-list, so a 200 answered as another media type (a login page, a
  proxy notice) is never saved as the file the user asked for. The reader checks the label, not
  the bytes: a server that relays a file must itself make sure the bytes are what it labels them.
  `image/*` also admits `image/svg+xml`, which can run script when opened: list exact types
  where that matters.
- The `Blob` keeps the server's media type only after it matched the allow-list.

## Tests

`api-reader.test.ts`: the envelope table row by row; the 2xx boundary for every reader; the
default caps at their exact size and one byte over; `json` on empty and non-JSON bodies; the
same message as `Result.parse` with `ApiFailures.DEFAULT_MESSAGE` for twelve body shapes; the
error-body cap; a byte-order mark; `json` with and without an error schema; `text` and `binary`
type, size, encoding and byte-exactness cases; and a planted value in eight hostile bodies read
by every reader, which must never come back out (with a positive control that a server's own
sentence does).
