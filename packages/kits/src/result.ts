import { z } from "zod/v4"

export type OkResult<T> = {
  readonly isOk: true
  readonly isError: false
  readonly data: T
}

export type ErrorResult<E> = {
  readonly isOk: false
  readonly isError: true
  readonly error: E
}

export type ResultState<T, E> = OkResult<T> | ErrorResult<E>

export interface OkVariant<T, E> extends Result<T, E> {
  readonly state: OkResult<T>
  readonly data: T
  readonly error: undefined
}

export interface ErrorVariant<T, E> extends Result<T, E> {
  readonly state: ErrorResult<E>
  readonly data: undefined
  readonly error: E
}

export type ResultMatcher<T, E, A, B = A> = {
  readonly ok: (data: T) => A
  readonly error: (error: E) => B
}

export type ResultLike<T, E> = Result<T, E> | AsyncResult<T, E> | PromiseLike<Result<T, E>>

type MaybePromise<T> = T | PromiseLike<T>
type DataOf<R> = R extends Result<infer T, unknown> ? T : never
type ErrorOf<R> = R extends Result<unknown, infer E> ? E : never
type AllData<R extends readonly unknown[]> = { -readonly [K in keyof R]: DataOf<R[K]> }
type AwaitedAll<R extends readonly unknown[]> = { [K in keyof R]: Awaited<R[K]> }
type OnlyResults<R> = R extends readonly Result<unknown, unknown>[]
  ? unknown
  : readonly Result<unknown, unknown>[]
type OnlyResultLikes<R> = R extends readonly ResultLike<unknown, unknown>[]
  ? unknown
  : readonly ResultLike<unknown, unknown>[]

export class Result<T, E> {
  private static readonly WIRE = z.discriminatedUnion("isOk", [
    z.object({ isOk: z.literal(true), isError: z.literal(false), data: z.unknown() }),
    z.object({ isOk: z.literal(false), isError: z.literal(true), error: z.unknown() }),
  ])

  readonly state: ResultState<T, E>

  constructor(state: ResultState<T, E>) {
    this.state = state
  }

  static ok<T extends void = void, E = never>(): Result<T, E>
  static ok<T, E = never>(data: T): Result<T, E>
  static ok(data?: unknown): Result<unknown, unknown> {
    return new Result({ isOk: true, isError: false, data })
  }

  static error<E, T = never>(error: E): Result<T, E> {
    return new Result<T, E>({ isOk: false, isError: true, error })
  }

  static try<T, E>(
    run: () => T extends PromiseLike<unknown> ? never : T,
    onThrow: (cause: unknown) => E,
  ): Result<T, E> {
    try {
      return Result.ok(run() as T)
    } catch (cause) {
      return Result.error(onThrow(cause))
    }
  }

  static tryAsync<T, E>(
    run: () => MaybePromise<T>,
    onThrow: (cause: unknown) => E,
  ): AsyncResult<T, E> {
    return Result.fromPromise(new Promise<T>((resolve) => resolve(run())), onThrow)
  }

  static fromPromise<T, E>(
    promise: PromiseLike<T>,
    onReject: (cause: unknown) => E,
  ): AsyncResult<T, E> {
    return new AsyncResult(
      Promise.resolve(promise).then(
        (data) => Result.ok<T, E>(data),
        (cause: unknown) => Result.error<E, T>(onReject(cause)),
      ),
    )
  }

  static all<const R extends readonly unknown[]>(
    results: R & OnlyResults<R>,
  ): Result<AllData<R>, ErrorOf<R[number]>> {
    const data: unknown[] = []
    for (const result of results as readonly unknown[] as readonly Result<unknown, unknown>[]) {
      if (!result.state.isOk) return Result.error(result.state.error as ErrorOf<R[number]>)
      data.push(result.state.data)
    }
    return Result.ok(data as AllData<R>)
  }

  static parse<T, E>(
    dataSchema: z.ZodType<T>,
    errorSchema: z.ZodType<E>,
    raw: unknown,
    defaultError: E,
  ): Result<T, E> {
    const envelope = Result.WIRE.safeParse(raw)
    if (!envelope.success) return Result.error(defaultError)
    if (envelope.data.isOk) {
      const data = dataSchema.safeParse(envelope.data.data)
      return data.success ? Result.ok(data.data) : Result.error(defaultError)
    }
    const error = errorSchema.safeParse(envelope.data.error)
    return Result.error(error.success ? error.data : defaultError)
  }

  get data(): T | undefined {
    return this.state.isOk ? this.state.data : undefined
  }

  get error(): E | undefined {
    return this.state.isOk ? undefined : this.state.error
  }

  isOk(): this is OkVariant<T, E> {
    return this.state.isOk
  }

  isError(): this is ErrorVariant<T, E> {
    return !this.state.isOk
  }

  match<A, B = A>(matcher: ResultMatcher<T, E, A, B>): A | B {
    return this.state.isOk ? matcher.ok(this.state.data) : matcher.error(this.state.error)
  }

  map<U>(transform: (data: T) => U): Result<U, E> {
    return this.state.isOk ? Result.ok(transform(this.state.data)) : Result.error(this.state.error)
  }

  mapError<F>(transform: (error: E) => F): Result<T, F> {
    return this.state.isOk ? Result.ok(this.state.data) : Result.error(transform(this.state.error))
  }

  andThen<U, F>(next: (data: T) => Result<U, F>): Result<U, E | F>
  andThen<R extends Result<unknown, unknown>>(
    next: (data: T) => R,
  ): Result<DataOf<R>, E | ErrorOf<R>>
  andThen(next: (data: T) => Result<unknown, unknown>): Result<unknown, unknown> {
    return this.state.isOk ? next(this.state.data) : Result.error(this.state.error)
  }

  orElse<U, F>(recover: (error: E) => Result<U, F>): Result<T | U, F>
  orElse<R extends Result<unknown, unknown>>(
    recover: (error: E) => R,
  ): Result<T | DataOf<R>, ErrorOf<R>>
  orElse(recover: (error: E) => Result<unknown, unknown>): Result<unknown, unknown> {
    return this.state.isOk ? Result.ok(this.state.data) : recover(this.state.error)
  }

  tap(effect: (data: T) => void): this {
    if (this.state.isOk) effect(this.state.data)
    return this
  }

  tapError(effect: (error: E) => void): this {
    if (!this.state.isOk) effect(this.state.error)
    return this
  }

  unwrap(): T {
    if (this.state.isOk) return this.state.data
    throw new Error("Called unwrap() on an Error result")
  }

  unwrapError(): E {
    if (!this.state.isOk) return this.state.error
    throw new Error("Called unwrapError() on an Ok result")
  }

  unwrapOr<U>(fallback: U): T | U {
    return this.state.isOk ? this.state.data : fallback
  }

  unwrapOrElse<U>(recover: (error: E) => U): T | U {
    return this.state.isOk ? this.state.data : recover(this.state.error)
  }

  toAsync(): AsyncResult<T, E> {
    return new AsyncResult(this)
  }

  toJSON(): ResultState<T, E> {
    return this.state
  }
}

export class AsyncResult<T, E> implements PromiseLike<Result<T, E>> {
  private readonly promise: Promise<Result<T, E>>

  constructor(source: ResultLike<T, E>) {
    this.promise = Promise.resolve(source)
  }

  static all<const R extends readonly unknown[]>(
    results: R & OnlyResultLikes<R>,
  ): AsyncResult<AllData<AwaitedAll<R>>, ErrorOf<Awaited<R[number]>>> {
    return new AsyncResult(
      Promise.all(results as readonly unknown[] as readonly ResultLike<unknown, unknown>[]).then(
        (settled) =>
          Result.all(settled) as Result<unknown, unknown> as Result<
            AllData<AwaitedAll<R>>,
            ErrorOf<Awaited<R[number]>>
          >,
      ),
    )
  }

  then<A = Result<T, E>, B = never>(
    onfulfilled?: ((result: Result<T, E>) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.promise.then(onfulfilled, onrejected)
  }

  toPromise(): Promise<Result<T, E>> {
    return this.promise
  }

  async match<A, B = A>(
    matcher: ResultMatcher<T, E, MaybePromise<A>, MaybePromise<B>>,
  ): Promise<A | B> {
    return (await this.promise).match(matcher)
  }

  map<U>(transform: (data: T) => MaybePromise<U>): AsyncResult<U, E> {
    return this.step(async (state) =>
      state.isOk ? Result.ok(await transform(state.data)) : Result.error(state.error),
    )
  }

  mapError<F>(transform: (error: E) => MaybePromise<F>): AsyncResult<T, F> {
    return this.step(async (state) =>
      state.isOk ? Result.ok(state.data) : Result.error(await transform(state.error)),
    )
  }

  andThen<U, F>(next: (data: T) => ResultLike<U, F>): AsyncResult<U, E | F>
  andThen<R extends ResultLike<unknown, unknown>>(
    next: (data: T) => R,
  ): AsyncResult<DataOf<Awaited<R>>, E | ErrorOf<Awaited<R>>>
  andThen(next: (data: T) => ResultLike<unknown, unknown>): AsyncResult<unknown, unknown> {
    return this.step<unknown, unknown>(async (state) =>
      state.isOk ? next(state.data) : Result.error(state.error),
    )
  }

  orElse<U, F>(recover: (error: E) => ResultLike<U, F>): AsyncResult<T | U, F>
  orElse<R extends ResultLike<unknown, unknown>>(
    recover: (error: E) => R,
  ): AsyncResult<T | DataOf<Awaited<R>>, ErrorOf<Awaited<R>>>
  orElse(recover: (error: E) => ResultLike<unknown, unknown>): AsyncResult<unknown, unknown> {
    return this.step<unknown, unknown>(async (state) =>
      state.isOk ? Result.ok(state.data) : recover(state.error),
    )
  }

  tap(effect: (data: T) => MaybePromise<unknown>): AsyncResult<T, E> {
    return new AsyncResult(
      this.promise.then(async (result) => {
        if (result.state.isOk) await effect(result.state.data)
        return result
      }),
    )
  }

  tapError(effect: (error: E) => MaybePromise<unknown>): AsyncResult<T, E> {
    return new AsyncResult(
      this.promise.then(async (result) => {
        if (!result.state.isOk) await effect(result.state.error)
        return result
      }),
    )
  }

  async unwrap(): Promise<T> {
    return (await this.promise).unwrap()
  }

  async unwrapError(): Promise<E> {
    return (await this.promise).unwrapError()
  }

  async unwrapOr<U>(fallback: U): Promise<T | Awaited<U>> {
    const { state } = await this.promise
    return state.isOk ? state.data : await fallback
  }

  async unwrapOrElse<U>(recover: (error: E) => MaybePromise<U>): Promise<T | U> {
    const { state } = await this.promise
    return state.isOk ? state.data : recover(state.error)
  }

  private step<U, F>(run: (state: ResultState<T, E>) => Promise<Result<U, F>>): AsyncResult<U, F> {
    return new AsyncResult(this.promise.then((result) => run(result.state)))
  }
}

export class SchemaResult<T, E> extends Result<T, E> {
  constructor(
    dataSchema: z.ZodType<T>,
    errorSchema: z.ZodType<E>,
    rawData: unknown,
    defaultError: E,
  ) {
    super(Result.parse(dataSchema, errorSchema, rawData, defaultError).state)
  }
}
