import { describe, expect, expectTypeOf, it, vi } from "vitest"
import { z } from "zod/v4"
import { AsyncResult, Result, SchemaResult, type ResultState } from "./result"

type Person = { name: string; age: number }

const PERSON = z.object({ name: z.string(), age: z.number() })
const ada: Person = { name: "Ada", age: 36 }

class Fixtures {
  static ok(value: number): Result<number, string> {
    return Result.ok(value)
  }

  static failed(message: string): Result<number, string> {
    return Result.error(message)
  }

  static async later<T>(value: T): Promise<T> {
    await Promise.resolve()
    return value
  }

  static half(value: number): Result<number, string> {
    return value % 2 === 0 ? Result.ok(value / 2) : Result.error("odd")
  }

  static async lookup(id: number): Promise<Result<Person, string>> {
    if (id < 0) return Result.error("not found")
    return Result.ok(ada)
  }
}

describe("Result construction", () => {
  it("ok holds data", () => {
    const result = Result.ok(1)
    expect(result.isOk()).toBe(true)
    expect(result.isError()).toBe(false)
    expect(result.data).toBe(1)
    expect(result.error).toBeUndefined()
    expect(result.state).toEqual({ isOk: true, isError: false, data: 1 })
  })

  it("ok with no argument holds undefined", () => {
    const result: Result<void, string> = Result.ok()
    expect(result.isOk()).toBe(true)
    expect(result.unwrap()).toBeUndefined()
  })

  it("error holds the error", () => {
    const result = Result.error("boom")
    expect(result.isOk()).toBe(false)
    expect(result.isError()).toBe(true)
    expect(result.error).toBe("boom")
    expect(result.data).toBeUndefined()
    expect(result.state).toEqual({ isOk: false, isError: true, error: "boom" })
  })

  it("the constructor still takes the plain form", () => {
    const ok = new Result<number, string>({ isOk: true, isError: false, data: 2 })
    const failed = new Result<number, string>({ isOk: false, isError: true, error: "no" })
    expect(ok).toEqual(Result.ok(2))
    expect(failed).toEqual(Result.error("no"))
    expect(ok.unwrap()).toBe(2)
    expect(failed.unwrapError()).toBe("no")
  })

  it("keeps falsy data and errors", () => {
    expect(Result.ok(0).unwrap()).toBe(0)
    expect(Result.ok("").unwrap()).toBe("")
    expect(Result.ok(null).unwrap()).toBeNull()
    expect(Result.error(0).unwrapError()).toBe(0)
    expect(Result.error("").isError()).toBe(true)
  })
})

describe("Result unwrapping", () => {
  it("unwrap throws on an error with the documented message", () => {
    expect(() => Fixtures.failed("no").unwrap()).toThrow("Called unwrap() on an Error result")
  })

  it("unwrapError throws on ok with the documented message", () => {
    expect(() => Fixtures.ok(1).unwrapError()).toThrow("Called unwrapError() on an Ok result")
  })

  it("the thrown message never carries the error or the data", () => {
    const planted = "planted-secret-7f3a"
    const messages = [
      Result.try(
        () => Result.error(planted).unwrap(),
        (cause) => String(cause),
      ),
      Result.try(
        () => Result.ok(planted).unwrapError(),
        (cause) => String(cause),
      ),
    ]
    for (const message of messages) expect(message.unwrapError()).not.toContain(planted)
  })

  it("unwrapOr and unwrapOrElse fall back only on an error", () => {
    expect(Fixtures.ok(1).unwrapOr(9)).toBe(1)
    expect(Fixtures.failed("no").unwrapOr(9)).toBe(9)
    expect(Fixtures.ok(1).unwrapOrElse((error) => error.length)).toBe(1)
    expect(Fixtures.failed("four").unwrapOrElse((error) => error.length)).toBe(4)
  })
})

describe("Result pattern matching", () => {
  it("match runs exactly one arm", () => {
    const ok = vi.fn((value: number) => `ok ${value}`)
    const error = vi.fn((message: string) => `error ${message}`)
    expect(Fixtures.ok(1).match({ ok, error })).toBe("ok 1")
    expect(error).not.toHaveBeenCalled()
    expect(Fixtures.failed("no").match({ ok, error })).toBe("error no")
    expect(ok).toHaveBeenCalledTimes(1)
  })

  it("match returns the union of both arms", () => {
    const matched = Fixtures.ok(1).match({ ok: (value) => value, error: () => null })
    expectTypeOf(matched).toEqualTypeOf<number | null>()
  })

  it("isOk narrows data and isError narrows error", () => {
    const result = Fixtures.ok(1)
    expectTypeOf(result.data).toEqualTypeOf<number | undefined>()
    expectTypeOf(result.error).toEqualTypeOf<string | undefined>()
    if (result.isOk()) {
      expectTypeOf(result.data).toEqualTypeOf<number>()
      expectTypeOf(result.error).toEqualTypeOf<undefined>()
    } else {
      expectTypeOf(result).toEqualTypeOf<Result<number, string>>()
    }
    if (result.isError()) {
      expectTypeOf(result.error).toEqualTypeOf<string>()
      expectTypeOf(result.data).toEqualTypeOf<undefined>()
    } else {
      expectTypeOf(result).toEqualTypeOf<Result<number, string>>()
    }
  })

  it("the branch a guard rejects is never `never`, whatever T and E are", () => {
    const blank: Result<void, string> = Result.ok()
    if (blank.isOk()) expectTypeOf(blank.data).toExtend<void>()
    else expectTypeOf(blank).toEqualTypeOf<Result<void, string>>()

    const hollow: Result<undefined, undefined> = Result.ok(undefined)
    if (hollow.isError()) expectTypeOf(hollow.error).toEqualTypeOf<undefined>()
    else expectTypeOf(hollow).toEqualTypeOf<Result<undefined, undefined>>()

    const safe: Result<number, never> = Result.ok(1)
    if (safe.isOk()) expectTypeOf(safe.data).toEqualTypeOf<number>()
    else expectTypeOf(safe).toEqualTypeOf<Result<number, never>>()
  })

  it("a narrowed result is still returnable as the wider one", () => {
    const widen = (result: Result<number, string>): Result<number, string> => {
      if (result.isError()) return result
      return result
    }
    expect(widen(Fixtures.failed("no")).unwrapError()).toBe("no")
  })

  it("state narrows both ways as a plain union", () => {
    const read = (result: Result<number, string>): number | string => {
      const state = result.state
      if (state.isError) return state.error
      return state.data
    }
    expect(read(Fixtures.ok(1))).toBe(1)
    expect(read(Fixtures.failed("no"))).toBe("no")
  })
})

describe("Result chaining", () => {
  it("map and mapError touch only their own case", () => {
    expect(
      Fixtures.ok(2)
        .map((value) => value * 2)
        .unwrap(),
    ).toBe(4)
    expect(
      Fixtures.failed("no")
        .map((value) => value * 2)
        .unwrapError(),
    ).toBe("no")
    expect(
      Fixtures.failed("no")
        .mapError((error) => error.length)
        .unwrapError(),
    ).toBe(2)
    expect(
      Fixtures.ok(2)
        .mapError((error) => error.length)
        .unwrap(),
    ).toBe(2)
  })

  it("andThen short-circuits on the first error", () => {
    const next = vi.fn(Fixtures.half)
    expect(Fixtures.ok(8).andThen(next).andThen(next).unwrap()).toBe(2)
    expect(Fixtures.ok(6).andThen(next).andThen(next).unwrapError()).toBe("odd")
    next.mockClear()
    expect(Fixtures.failed("no").andThen(next).unwrapError()).toBe("no")
    expect(next).not.toHaveBeenCalled()
  })

  it("andThen unions the error types, also for a callback with no annotation", () => {
    const chained = Fixtures.ok(1).andThen((value) =>
      value > 0 ? Result.ok(String(value)) : Result.error(404),
    )
    expectTypeOf(chained).toEqualTypeOf<Result<string, string | number>>()
    expect(chained.unwrap()).toBe("1")
  })

  it("orElse recovers from an error and skips ok", () => {
    const recover = vi.fn((error: string) => Result.ok<number, boolean>(error.length))
    expect(Fixtures.failed("four").orElse(recover).unwrap()).toBe(4)
    recover.mockClear()
    expect(Fixtures.ok(1).orElse(recover).unwrap()).toBe(1)
    expect(recover).not.toHaveBeenCalled()
    expectTypeOf(Fixtures.ok(1).orElse(recover)).toEqualTypeOf<Result<number, boolean>>()
  })

  it("tap and tapError run a side effect and return the same result", () => {
    const seen: unknown[] = []
    const ok = Fixtures.ok(1)
    const failed = Fixtures.failed("no")
    expect(ok.tap((value) => seen.push(value)).tapError((error) => seen.push(error))).toBe(ok)
    expect(failed.tap((value) => seen.push(value)).tapError((error) => seen.push(error))).toBe(
      failed,
    )
    expect(seen).toEqual([1, "no"])
  })
})

describe("Result typing", () => {
  it("ok and error take their other type from where they are returned", () => {
    const ok: Result<number, string> = Result.ok(1)
    const failed: Result<number, string> = Result.error("no")
    expectTypeOf(Result.ok(1)).toEqualTypeOf<Result<number, never>>()
    expectTypeOf(Result.error("no")).toEqualTypeOf<Result<never, string>>()
    expect([ok.isOk(), failed.isOk()]).toEqual([true, false])
  })

  it("a result with a narrower type is assignable to a wider one", () => {
    expectTypeOf<Result<number, never>>().toExtend<Result<number, string>>()
    expectTypeOf<Result<never, string>>().toExtend<Result<number, string>>()
    expectTypeOf<Result<number, string>>().not.toExtend<Result<string, string>>()
    expectTypeOf<Result<number, string>>().not.toExtend<Result<number, number>>()
    expectTypeOf<AsyncResult<number, never>>().toExtend<AsyncResult<number, string>>()
    expectTypeOf<AsyncResult<number, string>>().not.toExtend<AsyncResult<number, number>>()
  })

  it("an async function returns ok and error without type arguments", async () => {
    expect((await Fixtures.lookup(1)).unwrap()).toEqual(ada)
    expect((await Fixtures.lookup(-1)).unwrapError()).toBe("not found")
  })
})

describe("Result.try", () => {
  it("returns what run returns", () => {
    expect(
      Result.try(
        () => JSON.parse("[1]") as number[],
        () => "bad json",
      ).unwrap(),
    ).toEqual([1])
  })

  it("turns a throw into an error and hands onThrow the cause", () => {
    const onThrow = vi.fn((cause: unknown) => (cause instanceof SyntaxError ? "bad json" : "other"))
    expect(Result.try(() => JSON.parse("{"), onThrow).unwrapError()).toBe("bad json")
    expect(onThrow).toHaveBeenCalledTimes(1)
  })
})

describe("Result.all", () => {
  it("collects a tuple of data in order", () => {
    const all = Result.all([Fixtures.ok(1), Result.ok<string, boolean>("two")])
    expectTypeOf(all).toEqualTypeOf<Result<[number, string], string | boolean>>()
    expect(all.unwrap()).toEqual([1, "two"])
  })

  it("returns the first error in order", () => {
    const all = Result.all([Fixtures.ok(1), Fixtures.failed("first"), Fixtures.failed("second")])
    expect(all.unwrapError()).toBe("first")
  })

  it("an array in gives an array out, and an empty list is ok", () => {
    const list: Result<number, string>[] = [Fixtures.ok(1), Fixtures.ok(2)]
    const all = Result.all(list)
    expectTypeOf(all).toEqualTypeOf<Result<number[], string>>()
    expect(all.unwrap()).toEqual([1, 2])
    expect(Result.all([]).unwrap()).toEqual([])
  })
})

describe("Result.parse", () => {
  const parse = (raw: unknown) => Result.parse(PERSON, z.string(), raw, "default")

  it("reads a well-formed ok", () => {
    const result = parse({ isOk: true, isError: false, data: ada })
    expectTypeOf(result).toEqualTypeOf<Result<Person, string>>()
    expect(result.unwrap()).toEqual(ada)
  })

  it("reads a well-formed error", () => {
    expect(parse({ isOk: false, isError: true, error: "denied" }).unwrapError()).toBe("denied")
  })

  it.each([
    ["data that fails its schema", { isOk: true, isError: false, data: { name: "Ada" } }],
    ["an error that fails its schema", { isOk: false, isError: true, error: { code: 1 } }],
    ["contradicting flags", { isOk: true, isError: true, data: ada }],
    ["a missing flag", { isOk: true, data: ada }],
    ["a string", "<html>502 Bad Gateway</html>"],
    ["null", null],
    ["undefined", undefined],
    ["an array", [ada]],
  ])("falls back to the default error on %s", (_label, raw) => {
    const result = parse(raw)
    expect(result.isError()).toBe(true)
    expect(result.unwrapError()).toBe("default")
  })

  it("drops keys the data schema does not know", () => {
    const result = parse({ isOk: true, isError: false, data: { ...ada, internal: "host-17" } })
    expect(result.unwrap()).toEqual(ada)
  })

  it("never relays an unexpected body", () => {
    const planted = "planted-internal-host.example"
    const result = parse({ isOk: false, isError: true, error: { page: planted } })
    expect(JSON.stringify(result)).not.toContain(planted)
  })

  it("round-trips through JSON", () => {
    const wire: unknown = JSON.parse(JSON.stringify(Result.ok<Person, string>(ada)))
    expect(wire).toEqual({ isOk: true, isError: false, data: ada })
    expect(parse(wire).unwrap()).toEqual(ada)
    const failed: unknown = JSON.parse(JSON.stringify(Result.error("denied")))
    expect(parse(failed).unwrapError()).toBe("denied")
  })
})

describe("SchemaResult", () => {
  it("is a Result built by Result.parse", () => {
    const raw = { isOk: true, isError: false, data: ada }
    const result = new SchemaResult(PERSON, z.string(), raw, "default")
    expect(result).toBeInstanceOf(Result)
    expectTypeOf(result).toExtend<Result<Person, string>>()
    expect(result.state).toEqual(Result.parse(PERSON, z.string(), raw, "default").state)
    expect(result.map((person) => person.name).unwrap()).toBe("Ada")
  })

  it("falls back to the default error", () => {
    const result = new SchemaResult(PERSON, z.string(), "<html>", "default")
    expect(result.isOk()).toBe(false)
    expect(result.unwrapError()).toBe("default")
    if (result.isError()) expectTypeOf(result.error).toEqualTypeOf<string>()
  })
})

describe("AsyncResult", () => {
  it("awaits to a Result", async () => {
    const pending = Fixtures.ok(1).toAsync()
    expect(pending).toBeInstanceOf(AsyncResult)
    const result = await pending
    expectTypeOf(result).toEqualTypeOf<Result<number, string>>()
    expect(result.unwrap()).toBe(1)
    expect((await pending.toPromise()).unwrap()).toBe(1)
  })

  it("wraps a promise of a result", async () => {
    const pending = new AsyncResult(Fixtures.lookup(1))
    expectTypeOf(pending).toEqualTypeOf<AsyncResult<Person, string>>()
    expect(await pending.map((person) => person.name).unwrap()).toBe("Ada")
  })

  it("map and mapError take sync or async callbacks", async () => {
    const doubled = Fixtures.ok(2)
      .toAsync()
      .map((value) => Fixtures.later(value * 2))
      .map((value) => value + 1)
    expectTypeOf(doubled).toEqualTypeOf<AsyncResult<number, string>>()
    expect(await doubled.unwrap()).toBe(5)
    const failed = Fixtures.failed("no")
      .toAsync()
      .mapError((error) => Fixtures.later(error.length))
    expectTypeOf(failed).toEqualTypeOf<AsyncResult<number, number>>()
    expect(await failed.unwrapError()).toBe(2)
  })

  it("andThen takes a Result, a promise of one, or an AsyncResult", async () => {
    const chained = Fixtures.ok(8)
      .toAsync()
      .andThen(Fixtures.half)
      .andThen((value) => Fixtures.later(Fixtures.half(value)))
      .andThen((value) => Result.ok<number, boolean>(value).toAsync())
    expectTypeOf(chained).toEqualTypeOf<AsyncResult<number, string | boolean>>()
    expect(await chained.unwrap()).toBe(2)
  })

  it("andThen short-circuits: later steps do not run after an error", async () => {
    const next = vi.fn(Fixtures.lookup)
    const result = await Fixtures.ok(3).toAsync().andThen(Fixtures.half).andThen(next)
    expect(result.unwrapError()).toBe("odd")
    expect(next).not.toHaveBeenCalled()
  })

  it("orElse recovers from an error", async () => {
    const recovered = Fixtures.failed("four")
      .toAsync()
      .orElse((error) => Fixtures.later(Result.ok<number, boolean>(error.length)))
    expectTypeOf(recovered).toEqualTypeOf<AsyncResult<number, boolean>>()
    expect(await recovered.unwrap()).toBe(4)
    expect(
      await Fixtures.ok(1)
        .toAsync()
        .orElse(() => Fixtures.failed("unused"))
        .unwrap(),
    ).toBe(1)
  })

  it("tap and tapError await their effect and keep the result", async () => {
    const seen: unknown[] = []
    const record = async (value: unknown) => {
      await Fixtures.later(null)
      seen.push(value)
    }
    const ok = await Fixtures.ok(1).toAsync().tap(record).tapError(record)
    const failed = await Fixtures.failed("no").toAsync().tap(record).tapError(record)
    expect(seen).toEqual([1, "no"])
    expect(ok.unwrap()).toBe(1)
    expect(failed.unwrapError()).toBe("no")
  })

  it("match takes sync or async arms", async () => {
    const matched = Fixtures.ok(1)
      .toAsync()
      .match({ ok: (value) => Fixtures.later(`ok ${value}`), error: () => null })
    expectTypeOf(matched).toEqualTypeOf<Promise<string | null>>()
    expect(await matched).toBe("ok 1")
    expect(
      await Fixtures.failed("no")
        .toAsync()
        .match({ ok: () => "ok", error: (error) => error }),
    ).toBe("no")
  })

  it("unwrap and unwrapError reject on the wrong case", async () => {
    await expect(Fixtures.failed("no").toAsync().unwrap()).rejects.toThrow(
      "Called unwrap() on an Error result",
    )
    await expect(Fixtures.ok(1).toAsync().unwrapError()).rejects.toThrow(
      "Called unwrapError() on an Ok result",
    )
  })

  it("unwrapOr and unwrapOrElse fall back only on an error", async () => {
    expect(await Fixtures.ok(1).toAsync().unwrapOr(9)).toBe(1)
    expect(await Fixtures.failed("no").toAsync().unwrapOr(9)).toBe(9)
    expect(
      await Fixtures.failed("four")
        .toAsync()
        .unwrapOrElse((error) => Fixtures.later(error.length)),
    ).toBe(4)
    expect(
      await Fixtures.ok(1)
        .toAsync()
        .unwrapOrElse(() => 9),
    ).toBe(1)
  })

  it("a callback that throws rejects the chain", async () => {
    const chain = Fixtures.ok(1)
      .toAsync()
      .map(() => {
        throw new Error("bug")
      })
    await expect(chain.toPromise()).rejects.toThrow("bug")
  })

  it("is returnable from an async function typed as a promise of a result", async () => {
    const run = async (): Promise<Result<number, string>> =>
      Fixtures.ok(4).toAsync().andThen(Fixtures.half)
    const result = await run()
    expect(result).toBeInstanceOf(Result)
    expect(result.unwrap()).toBe(2)
  })
})

describe("Result.tryAsync and Result.fromPromise", () => {
  it("fromPromise turns a rejection into an error", async () => {
    const result = await Result.fromPromise(Promise.reject(new Error("down")), (cause) =>
      cause instanceof Error ? cause.message : "unknown",
    )
    expect(result.unwrapError()).toBe("down")
  })

  it("fromPromise keeps a fulfilled value", async () => {
    const pending = Result.fromPromise(Fixtures.later(ada), () => "unreachable")
    expectTypeOf(pending).toEqualTypeOf<AsyncResult<Person, string>>()
    expect(await pending.unwrap()).toEqual(ada)
  })

  it("tryAsync catches a synchronous throw and a rejection alike", async () => {
    const thrown = await Result.tryAsync(
      (): Promise<number> => {
        throw new Error("sync")
      },
      () => "caught",
    )
    const rejected = await Result.tryAsync(
      async (): Promise<number> => {
        throw new Error("async")
      },
      () => "caught",
    )
    expect(thrown.unwrapError()).toBe("caught")
    expect(rejected.unwrapError()).toBe("caught")
  })

  it("tryAsync takes a sync or an async run", async () => {
    expect(
      await Result.tryAsync(
        () => 1,
        () => "no",
      ).unwrap(),
    ).toBe(1)
    expect(
      await Result.tryAsync(
        () => Fixtures.later(2),
        () => "no",
      ).unwrap(),
    ).toBe(2)
  })
})

describe("AsyncResult.all", () => {
  it("waits for sync and async results and collects a tuple", async () => {
    const all = AsyncResult.all([
      Fixtures.ok(1),
      Fixtures.lookup(1),
      Result.ok<string, boolean>("three").toAsync(),
    ])
    expectTypeOf(all).toEqualTypeOf<AsyncResult<[number, Person, string], string | boolean>>()
    expect(await all.unwrap()).toEqual([1, ada, "three"])
  })

  it("returns the first error in order, not the first to settle", async () => {
    const slow = new Promise<Result<number, string>>((resolve) =>
      setTimeout(() => resolve(Result.error("slow")), 5),
    )
    const all = await AsyncResult.all([slow, Fixtures.failed("fast")])
    expect(all.unwrapError()).toBe("slow")
  })
})

describe("the plain form", () => {
  it("toJSON is the state", () => {
    const result = Fixtures.ok(1)
    expectTypeOf(result.toJSON()).toEqualTypeOf<ResultState<number, string>>()
    expect(result.toJSON()).toBe(result.state)
  })
})

class FooError {
  readonly kind = "foo"
}

class BarError {
  readonly kind = "bar"
}

type Member = { id: string; email: string }
type Admin = { id: string; role: "admin" }

describe("review regressions: typing", () => {
  it("isOk narrows data to exactly T for unions of arrays and of objects", () => {
    const lists = Result.ok<string[] | number[], string>([1, 2])
    if (lists.isOk()) {
      expectTypeOf(lists.data).toEqualTypeOf<string[] | number[]>()
      expect(lists.data.map((item) => String(item))).toEqual(["1", "2"])
    }
    const people = Result.ok<Member | Admin, string>({ id: "1", role: "admin" })
    if (people.isOk()) {
      expectTypeOf(people.data).toEqualTypeOf<Member | Admin>()
      if ("role" in people.data) expectTypeOf(people.data).toEqualTypeOf<Admin>()
    }
    const failed = Result.error<FooError | BarError, number>(new FooError())
    if (failed.isError()) expectTypeOf(failed.error).toEqualTypeOf<FooError | BarError>()
    const blank: Result<void, string> = Result.ok()
    if (blank.isOk()) expectTypeOf(blank.data).toEqualTypeOf<void>()
  })

  it("ok with no argument takes <void, E>", () => {
    expectTypeOf(Result.ok<void, string>()).toEqualTypeOf<Result<void, string>>()
    expectTypeOf(Result.ok()).toEqualTypeOf<Result<void, never>>()
    expect(Result.ok<void, string>().isOk()).toBe(true)
  })

  it("try refuses an async run at compile time", () => {
    const sync = Result.try(
      () => 1,
      () => "no",
    )
    expectTypeOf(sync).toEqualTypeOf<Result<number, string>>()
    type AsyncRun = Parameters<typeof Result.try<Promise<number>, string>>[0]
    expectTypeOf<AsyncRun>().toEqualTypeOf<() => never>()
    expectTypeOf(async () => 1).not.toExtend<AsyncRun>()
    expectTypeOf(() => 1).toExtend<Parameters<typeof Result.try<number, string>>[0]>()
    const refused = Result.try((async () => 1) as unknown as () => number, () => "no")
    expect(refused.isOk()).toBe(true)
  })

  it("andThen and orElse add up different error types from one step", async () => {
    const step = (value: number): Result<Member, FooError> =>
      value > 0
        ? Result.ok({ id: String(value), email: "a@b.example" })
        : Result.error(new FooError())
    const mixed = Fixtures.ok(1).andThen((value) => {
      if (value > 99) return Result.error(new BarError())
      return step(value)
    })
    expectTypeOf(mixed).toEqualTypeOf<Result<Member, string | FooError | BarError>>()
    expect(mixed.unwrap().id).toBe("1")

    const asyncMixed = Fixtures.ok(1)
      .toAsync()
      .andThen((value) => (value > 99 ? Result.error(new BarError()) : Fixtures.later(step(value))))
    expectTypeOf(asyncMixed).toEqualTypeOf<AsyncResult<Member, string | FooError | BarError>>()
    expect((await asyncMixed.unwrap()).id).toBe("1")

    const recovered = Fixtures.failed("no").orElse((error) => {
      if (error === "foo") return Result.error(new FooError())
      return Result.error(new BarError())
    })
    expectTypeOf(recovered).toEqualTypeOf<Result<number, FooError | BarError>>()
    expect(recovered.unwrapError()).toBeInstanceOf(BarError)
  })

  it("andThen keeps a literal error type taken from the return position", () => {
    type Denied = "unavailable" | "unauthorized"
    const run = (result: Result<number, Denied>): Result<string, Denied> =>
      result.andThen((value) => (value > 0 ? Result.ok("yes") : Result.error("unauthorized")))
    expect(run(Result.ok(0)).unwrapError()).toBe("unauthorized")
  })

  it("all keeps the error type of results written inline", async () => {
    const inline = Result.all([Result.ok(1), Result.error("no")])
    expectTypeOf(inline).toEqualTypeOf<Result<[number, never], string>>()
    expect(inline.unwrapError()).toBe("no")
    const declared: Result<[number, string], string> = Result.all([Result.ok(1), Result.ok("a")])
    expect(declared.unwrap()).toEqual([1, "a"])
    const later = AsyncResult.all([Fixtures.later(Result.ok(1)), Fixtures.ok(2)])
    expectTypeOf(later).toEqualTypeOf<AsyncResult<[number, number], string>>()
    expect(await later.unwrap()).toEqual([1, 2])
    type Mixed = readonly [Result<number, string>, number]
    type Results = readonly [Result<number, string>, Result<string, string>]
    expectTypeOf<Mixed>().not.toExtend<Parameters<typeof Result.all<Mixed>>[0]>()
    expectTypeOf<Results>().toExtend<Parameters<typeof Result.all<Results>>[0]>()
    const misuse = () =>
      Result.all([Fixtures.ok(1), 2] as unknown as readonly Result<number, string>[])
    expect(misuse).toThrow()
  })
})

describe("review regressions: behaviour", () => {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

  it("orElse can fail again, sync and async", async () => {
    expect(
      Fixtures.failed("no")
        .orElse((error) => Result.error(error.length))
        .unwrapError(),
    ).toBe(2)
    expect(
      await Fixtures.failed("no")
        .toAsync()
        .orElse((error) => Fixtures.later(Result.error(error.length)))
        .unwrapError(),
    ).toBe(2)
  })

  it("async tap and tapError wait for a slow effect before the chain settles", async () => {
    const seen: unknown[] = []
    const record = async (value: unknown) => {
      await pause()
      seen.push(value)
    }
    await Fixtures.ok(1).toAsync().tap(record)
    expect(seen).toEqual([1])
    await Fixtures.failed("no").toAsync().tapError(record)
    expect(seen).toEqual([1, "no"])
    await Fixtures.ok(2)
      .toAsync()
      .tap((value) => seen.push(value))
    await Fixtures.failed("sync")
      .toAsync()
      .tapError((error) => seen.push(error))
    expect(seen).toEqual([1, "no", 2, "sync"])
  })

  it("an async tap that rejects rejects the chain", async () => {
    const chain = Fixtures.ok(1)
      .toAsync()
      .tap(() => Promise.reject(new Error("bug")))
    await expect(chain.toPromise()).rejects.toThrow("bug")
  })

  it("async mapError settles its transform, and the untouched case skips it", async () => {
    const mapped = await Fixtures.failed("no")
      .toAsync()
      .mapError(async (error) => {
        await pause()
        return error.length
      })
    expect(mapped.error).toBe(2)
    expect(
      (
        await Fixtures.failed("no")
          .toAsync()
          .mapError((error) => error.length)
      ).error,
    ).toBe(2)

    const transform = vi.fn(() => 0)
    const failed = await Fixtures.failed("no").toAsync().map(transform)
    const ok = await Fixtures.ok(1).toAsync().mapError(transform)
    expect(failed.state).toEqual({ isOk: false, isError: true, error: "no" })
    expect(ok.state).toEqual({ isOk: true, isError: false, data: 1 })
    expect(transform).not.toHaveBeenCalled()
  })

  it("async unwrapOr settles a promise fallback", async () => {
    const fallback = Fixtures.failed("no").toAsync().unwrapOr(Fixtures.later("x"))
    expectTypeOf(fallback).toEqualTypeOf<Promise<number | string>>()
    expect(await fallback).toBe("x")
  })

  it("AsyncResult.all rejects when an input rejects, like Promise.all", async () => {
    const all = AsyncResult.all([Fixtures.failed("first"), Promise.reject(new Error("boom"))])
    await expect(all.toPromise()).rejects.toThrow("boom")
  })

  it("a mapper that throws is not caught", async () => {
    const broken = () => {
      throw new Error("mapper bug")
    }
    expect(() => Result.try(() => JSON.parse("{"), broken)).toThrow("mapper bug")
    await expect(
      Result.fromPromise(Promise.reject(new Error("down")), broken).toPromise(),
    ).rejects.toThrow("mapper bug")
  })

  it("parse hands back the error schema's output, not the raw error", () => {
    const result = Result.parse(
      z.string(),
      z.object({ code: z.number() }),
      { isOk: false, isError: true, error: { code: 1, internal: "host-17" } },
      { code: 0 },
    )
    expect(result.unwrapError()).toEqual({ code: 1 })
  })

  it.each([
    ["contradicting flags", { isOk: false, isError: false, error: "x" }],
    ["a missing flag", { isOk: false, error: "x" }],
  ])("parse refuses an error envelope with %s", (_label, raw) => {
    expect(Result.parse(z.string(), z.string(), raw, "default").unwrapError()).toBe("default")
  })

  it("undefined data does not survive JSON: null does", () => {
    const wire: unknown = JSON.parse(JSON.stringify(Result.ok()))
    expect(wire).toEqual({ isOk: true, isError: false })
    expect(Result.parse(z.void(), z.string(), wire, "default").unwrapError()).toBe("default")
    const nulled: unknown = JSON.parse(JSON.stringify(Result.ok(null)))
    expect(Result.parse(z.null(), z.string(), nulled, "default").isOk()).toBe(true)
  })
})
