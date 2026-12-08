# api-failure.ts

Layer: kit `api-client`, client (browser). Why an API call gave no data, as a value a caller
can branch on, and the helpers to branch with. No I/O.

```ts
const result = await notesApi.exportNote(id)
if (!result.isOk()) {
  const message = ApiFailures.match(result.unwrapError(), {
    timeout: () => "The download took too long.",
    rejected: ({ status }) => (status === 401 ? "Please sign in." : "Try again later."),
    otherwise: () => "Couldn't download the note.",
  })
}
```

## `ApiInvalidReason`

Why a 2xx answer could not be accepted.

```ts
type ApiInvalidReason = "body" | "content-type" | "too-large"
```

## `ApiFailure`

Why a call gave no data. It holds a status and, at most, a detail that passed the call's own
error schema. It never holds a response body.

```ts
type ApiFailure<D = never> =
  | { readonly kind: "rejected"; readonly status: number; readonly detail: D | undefined }
  | { readonly kind: "invalid"; readonly status: number; readonly reason: ApiInvalidReason }
  | { readonly kind: "timeout" }
  | { readonly kind: "network" }
  | { readonly kind: "aborted" }
  | { readonly kind: "unexpected" }
```

| Kind         | Meaning                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rejected`   | The server said no: an error status, or an error envelope on any status. `detail` is what the call's error schema read from the body, or `undefined`.                            |
| `invalid`    | The server said yes (2xx) with a body the call cannot accept: `body` (not the expected shape, or empty), `content-type` (not an allowed media type), `too-large` (over the cap). |
| `timeout`    | The call's `timeoutMs` passed.                                                                                                                                                   |
| `network`    | No connection.                                                                                                                                                                   |
| `aborted`    | The call's `signal` was aborted, or the browser cancelled the request.                                                                                                           |
| `unexpected` | Anything else: a bug in a transport or a reader, not a server answer.                                                                                                            |

`D` is the type of `detail`. It is `never` for a call with no error schema (then `detail` is
always `undefined`) and `string` for an envelope call.

- `kind`: which of the six it is.
- `status`: the HTTP status, for `rejected` and `invalid`.
- `detail`: the schema-checked detail of a rejection, or `undefined`.
- `reason`: the `ApiInvalidReason` of an `invalid`.

## `ApiFailureKind`

The six kinds.

```ts
type ApiFailureKind = "rejected" | "invalid" | "timeout" | "network" | "aborted" | "unexpected"
```

## `ApiFailureArms`

One function per kind; each receives the failure narrowed to its kind.

```ts
type ApiFailureArms<D, A> = {
  readonly [K in ApiFailureKind]: (failure: Extract<ApiFailure<D>, { readonly kind: K }>) => A
}
```

## `ApiFailureMatcher`

Every arm, or some arms and an `otherwise`. Leaving out an arm without an `otherwise` does not
compile.

```ts
type ApiFailureMatcher<D, A> =
  | ApiFailureArms<D, A>
  | (Partial<ApiFailureArms<D, A>> & { readonly otherwise: (failure: ApiFailure<D>) => A })
```

## `ApiFailures`

Helpers to branch on a failure and to turn it into a sentence.

```ts
class ApiFailures {
  static readonly DEFAULT_MESSAGE: "Something went wrong. Please try again."
  static match<D, A>(failure: ApiFailure<D>, matcher: ApiFailureMatcher<D, A>): A
  static message(failure: ApiFailure<string>, fallback?: string): string
  static isStatus(failure: ApiFailure<unknown>, ...statuses: readonly number[]): boolean
}
```

- `DEFAULT_MESSAGE`: the sentence shown when a failure carries none of the server's own:
  `"Something went wrong. Please try again."`.
- `match(failure, matcher)`: runs the arm for the failure's kind, or `otherwise`. All arms
  return the same type. A plain `switch (failure.kind)` narrows just as well.
  - `failure`: the failure to branch on.
  - `matcher`: an `ApiFailureMatcher`.
- `message(failure, fallback)`: the `detail` of a rejection that has one (an empty string
  included: the server wrote it), else `fallback`. This is how `BaseApiService.envelope` turns a
  failure into the sentence a toast shows.
  - `failure`: a failure whose detail is a string.
  - `fallback`: the sentence otherwise; default `DEFAULT_MESSAGE`.
- `isStatus(failure, statuses)`: whether the server rejected the call with one of these
  statuses (`ApiFailures.isStatus(failure, 401, 403)`). False for every other kind, `invalid`
  included.
  - `failure`: any failure.
  - `statuses`: the statuses to look for, as separate arguments.

Failure modes: none thrown.

## Security

An `ApiFailure` cannot hold a response body. The only thing taken from a body is `detail`, and
only after it passed the error schema the call itself supplied; the kinds without a response
hold nothing at all. So whatever a gateway or an unexpected server error sent, a caller that
shows `ApiFailures.message(failure)` shows either a sentence the server wrote for the user or
the fixed default. A server's own sentence is trusted as written: this class does not audit
what servers put in it.

## Tests

`api-failure.test.ts`: every kind through a full matcher and through `otherwise`; that a
matcher with a missing arm and no `otherwise` is not assignable (checked as types); `message`
with and without a detail, with an empty detail, with another fallback, and `DEFAULT_MESSAGE`
itself; and `isStatus` for a rejection, an `invalid` and the kinds with no status.
