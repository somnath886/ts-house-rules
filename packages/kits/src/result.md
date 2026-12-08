# result.ts

Layer: kit `result`, shared (client and server, no I/O). An ok-or-error value that services,
repositories and API clients return instead of throwing, with pattern matching, chaining and an
async form. Its only dependency is zod (`zod/v4`, which zod 3.25+ and 4 both provide).

```ts
const user = await UserRepository.find(id) // Result<User, string>

// Pattern match: both arms are required.
const view = user.match({
  ok: (found) => ({ status: 200, body: found }),
  error: (message) => ({ status: 404, body: { message } }),
})

// Narrow: inside the branch, data loses its undefined.
if (user.isOk()) user.data.email

// Chain: an error skips the steps after it.
user.map((found) => found.email).unwrapOr("unknown")

// Chain async steps without awaiting each one.
const email = await Result.tryAsync(
  () => fetchUser(id),
  () => "unreachable",
)
  .andThen((found) => UserRepository.save(found))
  .map((saved) => saved.email)
  .unwrapOr("unknown")
```

## `OkResult`

The plain form of an ok result.

```ts
type OkResult<T> = { readonly isOk: true; readonly isError: false; readonly data: T }
```

- `isOk`: always `true`.
- `isError`: always `false`.
- `data`: the value.

## `ErrorResult`

The plain form of an error result.

```ts
type ErrorResult<E> = { readonly isOk: false; readonly isError: true; readonly error: E }
```

- `isOk`: always `false`.
- `isError`: always `true`.
- `error`: the error.

## `ResultState`

What a `Result` holds in `state`, and what it is on the wire: the JSON a server sends and
`Result.parse` reads. It is a discriminated union on `isOk` (and on `isError`), so `if`,
`switch` and early returns narrow it both ways.

```ts
type ResultState<T, E> = OkResult<T> | ErrorResult<E>
```

## `OkVariant`

What `isOk()` narrows a result to: `data` is exactly `T`, with no `undefined`.

```ts
interface OkVariant<T, E> extends Result<T, E> {
  readonly state: OkResult<T>
  readonly data: T
  readonly error: undefined
}
```

- `state`: the ok plain form.
- `data`: the value.
- `error`: always `undefined`.

## `ErrorVariant`

What `isError()` narrows a result to: `error` is exactly `E`, with no `undefined`.

```ts
interface ErrorVariant<T, E> extends Result<T, E> {
  readonly state: ErrorResult<E>
  readonly data: undefined
  readonly error: E
}
```

- `state`: the error plain form.
- `data`: always `undefined`.
- `error`: the error.

## `ResultMatcher`

The two arms of `match`. Both keys are required, so a match that forgets a case does not
compile.

```ts
type ResultMatcher<T, E, A, B = A> = {
  readonly ok: (data: T) => A
  readonly error: (error: E) => B
}
```

- `ok`: runs on an ok result with its data.
- `error`: runs on an error result with its error.

## `ResultLike`

What an `AsyncResult` step may return: a result now or one later. An `async` function that
returns `Promise<Result<T, E>>` fits as it is.

```ts
type ResultLike<T, E> = Result<T, E> | AsyncResult<T, E> | PromiseLike<Result<T, E>>
```

## `Result`

An ok-or-error value, returned instead of throwing.

```ts
class Result<T, E> {
  readonly state: ResultState<T, E>
  constructor(state: ResultState<T, E>)

  static ok<T extends void = void, E = never>(): Result<T, E>
  static ok<T, E = never>(data: T): Result<T, E>
  static error<E, T = never>(error: E): Result<T, E>
  static try<T, E>(
    run: () => T extends PromiseLike<unknown> ? never : T,
    onThrow: (cause: unknown) => E,
  ): Result<T, E>
  static tryAsync<T, E>(
    run: () => T | PromiseLike<T>,
    onThrow: (cause: unknown) => E,
  ): AsyncResult<T, E>
  static fromPromise<T, E>(
    promise: PromiseLike<T>,
    onReject: (cause: unknown) => E,
  ): AsyncResult<T, E>
  static all<T, E>(results: readonly Result<T, E>[]): Result<T[], E>
  static parse<T, E>(
    dataSchema: z.ZodType<T>,
    errorSchema: z.ZodType<E>,
    raw: unknown,
    defaultError: E,
  ): Result<T, E>

  get data(): T | undefined
  get error(): E | undefined
  isOk(): this is OkVariant<T, E>
  isError(): this is ErrorVariant<T, E>
  match<A, B = A>(matcher: ResultMatcher<T, E, A, B>): A | B
  map<U>(transform: (data: T) => U): Result<U, E>
  mapError<F>(transform: (error: E) => F): Result<T, F>
  andThen<U, F>(next: (data: T) => Result<U, F>): Result<U, E | F>
  andThen<R extends Result<unknown, unknown>>(
    next: (data: T) => R,
  ): Result<DataOf<R>, E | ErrorOf<R>>
  orElse<U, F>(recover: (error: E) => Result<U, F>): Result<T | U, F>
  orElse<R extends Result<unknown, unknown>>(
    recover: (error: E) => R,
  ): Result<T | DataOf<R>, ErrorOf<R>>
  tap(effect: (data: T) => void): this
  tapError(effect: (error: E) => void): this
  unwrap(): T
  unwrapError(): E
  unwrapOr<U>(fallback: U): T | U
  unwrapOrElse<U>(recover: (error: E) => U): T | U
  toAsync(): AsyncResult<T, E>
  toJSON(): ResultState<T, E>
}
```

### Making one

- `Result.ok(data)`, `Result.error(error)`: the two cases. The other type parameter comes from
  where the value is returned, so a function declared `Promise<Result<User, string>>` writes
  `return Result.ok(user)` and `return Result.error("not found")` with no type arguments.
  `Result.ok()` with no argument is a `Result<void, E>`, also written `Result.ok<void, E>()`.
  Once a method follows the factory (`Result.error("unavailable").map(…)`) there is no return
  position to read, so a literal error widens to `string`: give the type arguments there.
  - `data`: the value; leave it out for `void`.
  - `error`: the error.
- `new Result(state)`: the constructor takes the plain form (`{ isOk, isError, data | error }`).
  Prefer the two factories.
  - `state`: a `ResultState`.
- `Result.try(run, onThrow)`: runs synchronous code and turns a throw into an error. A `run`
  that returns a promise does not compile, because its rejection could not be caught: use
  `tryAsync`.
  - `run`: the code to run; its return value is the data.
  - `onThrow`: turns what was thrown into the error.
- `Result.tryAsync(run, onThrow)`: the same for async code. It catches a synchronous throw of
  `run` and a rejection of the promise it returns, and gives an `AsyncResult`.
  - `run`: sync or async code.
  - `onThrow`: turns the throw or the rejection into the error.
- `Result.fromPromise(promise, onReject)`: wraps a promise that already exists; a rejection
  becomes an error.
  - `promise`: the promise to wrap.
  - `onReject`: turns the rejection into the error.
- `Result.all(results)`: all the data in order, or the first error in order. A tuple in gives a
  tuple out (`Result.all([a, b])` is a `Result<[A, B], EA | EB>`); an empty list is ok. Every
  element must be a `Result`, or the call does not compile.
  - `results`: a list or tuple of results.
- `Result.parse(dataSchema, errorSchema, raw, defaultError)`: reads a result from unknown data
  (an API response, a stored value). If `raw` is not a well-formed `ResultState`, or the data
  (ok case) or the error (error case) fails its schema, the result is an error holding
  `defaultError`. What comes out is each schema's output, so keys a schema does not know are
  dropped.
  - `dataSchema`: reads the data of an ok envelope.
  - `errorSchema`: reads the error of an error envelope.
  - `raw`: the unknown value.
  - `defaultError`: the error for anything malformed.

### Reading one

There are three ways to branch, from most to least preferred:

- `match(matcher)` runs one arm and returns what it returns.
  - `matcher`: a `ResultMatcher`, both arms required.
- `isOk()` and `isError()` are type guards. In the branch they accept, `data` (or `error`) is
  the value with no `undefined`. A class type cannot narrow in the branch a guard rejects, so
  after `if (result.isError()) return …` the data is still `T | undefined`; use `unwrap()`
  there, or `state`.
- `state` is the plain union and narrows both ways:
  `const s = result.state; if (s.isError) return s.error; s.data`.

`data` and `error` never throw: each is `undefined` in the other case. That is ambiguous when
`T` itself includes `undefined`, so branch first.

- `unwrap()`: the data; throws `"Called unwrap() on an Error result"` on an error.
- `unwrapError()`: the error; throws `"Called unwrapError() on an Ok result"` on an ok result.
  Neither message contains the value held.
- `unwrapOr(fallback)`: the data, or `fallback` on an error.
  - `fallback`: the value to use instead.
- `unwrapOrElse(recover)`: the data, or what `recover` makes of the error.
  - `recover`: gets the error.

### Chaining

- `map(transform)` changes the data and `mapError(transform)` the error; the other case passes
  through.
  - `transform`: gets the data (or the error) and returns the new one.
- `andThen(next)` runs a step that returns a `Result`; an error skips it, and the error types
  add up (`E | F`), also when the branches of one step return different error types. The second
  overload reads the types from whatever union of results the step returns (`DataOf` and
  `ErrorOf` are the file's private helpers that take a result's data and error types).
  - `next`: gets the data and returns a `Result`.
- `orElse(recover)` is its mirror for recovering from an error; ok skips it.
  - `recover`: gets the error and returns a `Result`.
- `tap(effect)` and `tapError(effect)` run a side effect and return the same result.
  - `effect`: gets the data (or the error); its return value is ignored.
- `toAsync()` lifts the result into an `AsyncResult`, to chain async steps.
- `toJSON()` returns `state`, so `JSON.stringify(result)` writes the plain form and
  `Result.parse` reads it back, as long as the value survives JSON. JSON drops a data or an
  error that is `undefined`, and `Result.parse` treats the missing key as malformed, so a
  `Result.ok()` sent as JSON reads back as `defaultError`: send `Result.ok(null)` and read it
  with `z.null()`.

Failure modes: `unwrap()` and `unwrapError()` throw on the wrong case. A callback passed to
`map`, `andThen`, `match` and the others is not guarded: if it throws, the call throws. Only
`Result.try`, `Result.tryAsync` and `Result.fromPromise` catch, and they catch `run` or the
promise only: an `onThrow` or `onReject` that itself throws is not caught.

## `AsyncResult`

A `Result` that is still on its way. It has a `then`, so `await` gives the `Result`, and an
`async` function declared `Promise<Result<T, E>>` can return one directly. `toPromise()` gives
the real promise where a function that is not `async` must return one.

```ts
class AsyncResult<T, E> implements PromiseLike<Result<T, E>> {
  constructor(source: ResultLike<T, E>)
  static all<T, E>(results: readonly ResultLike<T, E>[]): AsyncResult<T[], E>

  then<A = Result<T, E>, B = never>(
    onfulfilled?: ((result: Result<T, E>) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B>
  toPromise(): Promise<Result<T, E>>
  match<A, B = A>(
    matcher: ResultMatcher<T, E, A | PromiseLike<A>, B | PromiseLike<B>>,
  ): Promise<A | B>
  map<U>(transform: (data: T) => U | PromiseLike<U>): AsyncResult<U, E>
  mapError<F>(transform: (error: E) => F | PromiseLike<F>): AsyncResult<T, F>
  andThen<U, F>(next: (data: T) => ResultLike<U, F>): AsyncResult<U, E | F>
  andThen<R extends ResultLike<unknown, unknown>>(
    next: (data: T) => R,
  ): AsyncResult<DataOf<Awaited<R>>, E | ErrorOf<Awaited<R>>>
  orElse<U, F>(recover: (error: E) => ResultLike<U, F>): AsyncResult<T | U, F>
  orElse<R extends ResultLike<unknown, unknown>>(
    recover: (error: E) => R,
  ): AsyncResult<T | DataOf<Awaited<R>>, ErrorOf<Awaited<R>>>
  tap(effect: (data: T) => unknown): AsyncResult<T, E>
  tapError(effect: (error: E) => unknown): AsyncResult<T, E>
  unwrap(): Promise<T>
  unwrapError(): Promise<E>
  unwrapOr<U>(fallback: U): Promise<T | Awaited<U>>
  unwrapOrElse<U>(recover: (error: E) => U | PromiseLike<U>): Promise<T | U>
}
```

Get one from `Result.tryAsync`, `Result.fromPromise`, `result.toAsync()` or
`new AsyncResult(source)`.

- `constructor(source)`: wraps a result now or later.
  - `source`: a `ResultLike`.
- `AsyncResult.all(results)`: waits for every result (sync or async), then gives all the data in
  order or the first error in order, not the first to settle. A tuple in gives a tuple out. An
  input that rejects makes `all` reject at once, like `Promise.all`, even when an earlier input
  is an error.
  - `results`: a list or tuple of `ResultLike`s.
- `then(onfulfilled, onrejected)`: what `await` calls; behaves like `Promise.then`.
  - `onfulfilled`: gets the settled `Result`.
  - `onrejected`: gets a rejection of the chain.
- `toPromise()`: the underlying promise.

It has the same chaining methods as `Result`, and every callback may be sync or async:

- `map(transform)`, `mapError(transform)`: as on `Result`; a promise returned is settled.
  - `transform`: gets the data (or the error).
- `andThen(next)`, `orElse(recover)`: take a step that returns any `ResultLike`, so a
  repository method that returns `Promise<Result<…>>` is a step as it is.
  - `next`: gets the data.
  - `recover`: gets the error.
- `tap(effect)`, `tapError(effect)`: await the effect, then carry on with the same result.
  - `effect`: gets the data (or the error).
- `match(matcher)`: runs the arm for the settled result's case.
  - `matcher`: a `ResultMatcher` whose arms may return promises.
- `unwrap()`, `unwrapError()`: the data or the error; reject on the wrong case.
- `unwrapOr(fallback)`: the data, or `fallback` (a promise given as the fallback is settled too).
  - `fallback`: the value to use instead.
- `unwrapOrElse(recover)`: the data, or what `recover` makes of the error.
  - `recover`: gets the error.

Failure modes: an `AsyncResult` made by `Result.tryAsync` or `Result.fromPromise` never rejects
from its source. A callback that throws or rejects later in the chain rejects the chain, like
any promise, as does a source promise passed to the constructor. `unwrap()` and
`unwrapError()` reject on the wrong case.

## `SchemaResult`

A `Result` built from unknown data: `new SchemaResult(a, b, raw, fallback)` holds what
`Result.parse(a, b, raw, fallback)` returns. It is a subclass, so it has every `Result` method
and is accepted wherever a `Result` is.

```ts
class SchemaResult<T, E> extends Result<T, E> {
  constructor(
    dataSchema: z.ZodType<T>,
    errorSchema: z.ZodType<E>,
    rawData: unknown,
    defaultError: E,
  )
}
```

```ts
const result = new SchemaResult(userSchema, z.string(), apiResponse, "Failed to parse response")
if (result.isOk()) result.data // { name: string, age: number }
```

- `constructor(dataSchema, errorSchema, rawData, defaultError)`: as `Result.parse`.
  - `dataSchema`: reads the data of an ok envelope.
  - `errorSchema`: reads the error of an error envelope.
  - `rawData`: the unknown value.
  - `defaultError`: the error for anything malformed.

## Security

- `Result.parse` and `SchemaResult` are how a client reads an untrusted response: an
  unexpected shape (a gateway's HTML error page, an error that is not the expected type)
  becomes the fixed `defaultError` and never reaches the UI.
- `toJSON()` writes the data or the error as held. A `Result` is not a response contract: a
  server still chooses what it sends, and an upstream error body must not be put in a `Result`
  that is then serialised to a client.
- The messages `unwrap()` and `unwrapError()` throw are fixed and never include the data or the
  error.

## Tests

`result.test.ts`: both factories and the plain-form constructor; the guards, including that the
rejected branch is never `never` for `void`, `undefined` and `never` type parameters; `match`;
every chaining method on `Result` and `AsyncResult` with sync and async callbacks;
short-circuiting; `Result.try`, `Result.tryAsync` and `Result.fromPromise`; `Result.all` and
`AsyncResult.all` (tuple typing, first error in order); `Result.parse` on well-formed,
malformed and non-object input, a planted value that must not come back out, and a JSON round
trip; `SchemaResult` as a subclass. A second block pins what a review found: narrowing over
unions of arrays and objects, steps whose branches return different error types, `all` over
results written inline, `Result.try` refusing an async `run` and `Result.all` refusing a
non-result element (checked as types, since the kit has no comments for `@ts-expect-error`),
slow and rejecting async side effects, a mapper that throws, the error arm of `Result.parse`,
and `undefined` not surviving JSON. Type expectations use `expectTypeOf` and are checked by
`tsc`.
