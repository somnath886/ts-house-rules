import { describe, expect, expectTypeOf, it } from "vitest"
import { ApiFailures, type ApiFailure, type ApiFailureMatcher } from "./api-failure"

const ALL: ApiFailure<string>[] = [
  { kind: "rejected", status: 403, detail: "No access" },
  { kind: "rejected", status: 502, detail: undefined },
  { kind: "invalid", status: 200, reason: "content-type" },
  { kind: "timeout" },
  { kind: "network" },
  { kind: "aborted" },
  { kind: "unexpected" },
]

describe("ApiFailures.match", () => {
  it("runs the arm of the failure's kind with the narrowed failure", () => {
    const seen = ALL.map((failure) =>
      ApiFailures.match(failure, {
        rejected: ({ status, detail }) => `rejected ${status} ${detail ?? "-"}`,
        invalid: ({ status, reason }) => `invalid ${status} ${reason}`,
        timeout: () => "timeout",
        network: () => "network",
        aborted: () => "aborted",
        unexpected: () => "unexpected",
      }),
    )
    expect(seen).toEqual([
      "rejected 403 No access",
      "rejected 502 -",
      "invalid 200 content-type",
      "timeout",
      "network",
      "aborted",
      "unexpected",
    ])
  })

  it("falls to otherwise for the kinds with no arm", () => {
    const seen = ALL.map((failure) =>
      ApiFailures.match(failure, {
        timeout: () => "slow",
        otherwise: (other) => `other ${other.kind}`,
      }),
    )
    expect(seen).toEqual([
      "other rejected",
      "other rejected",
      "other invalid",
      "slow",
      "other network",
      "other aborted",
      "other unexpected",
    ])
  })

  it("does not compile with a missing arm and no otherwise", () => {
    type TwoArms = { timeout: () => number; network: () => number }
    expectTypeOf<TwoArms>().not.toExtend<ApiFailureMatcher<string, number>>()
    expectTypeOf<TwoArms & { otherwise: () => number }>().toExtend<
      ApiFailureMatcher<string, number>
    >()
    const partial = () =>
      ApiFailures.match(ALL[0]!, {
        timeout: () => 1,
        network: () => 2,
      } as unknown as ApiFailureMatcher<string, number>)
    expect(partial).toThrow()
  })

  it("returns what the arms return", () => {
    const matched = ApiFailures.match(ALL[0]!, { rejected: () => 1, otherwise: () => 0 })
    expectTypeOf(matched).toEqualTypeOf<number>()
    expect(matched).toBe(1)
  })
})

describe("ApiFailures.message", () => {
  it("defaults to a fixed sentence", () => {
    expect(ApiFailures.DEFAULT_MESSAGE).toBe("Something went wrong. Please try again.")
  })

  it("is the detail of a rejection that has one", () => {
    expect(ApiFailures.message({ kind: "rejected", status: 400, detail: "Limit reached" })).toBe(
      "Limit reached",
    )
  })

  it("is the default sentence for everything else", () => {
    for (const failure of ALL.slice(1)) {
      expect(ApiFailures.message(failure)).toBe(ApiFailures.DEFAULT_MESSAGE)
    }
  })

  it("takes another fallback", () => {
    expect(ApiFailures.message({ kind: "network" }, "Offline")).toBe("Offline")
  })

  it("keeps an empty detail: the route wrote it", () => {
    expect(ApiFailures.message({ kind: "rejected", status: 400, detail: "" })).toBe("")
  })
})

describe("ApiFailures.isStatus", () => {
  it("is true only for a rejection with one of the statuses", () => {
    expect(
      ApiFailures.isStatus({ kind: "rejected", status: 401, detail: undefined }, 401, 403),
    ).toBe(true)
    expect(
      ApiFailures.isStatus({ kind: "rejected", status: 404, detail: undefined }, 401, 403),
    ).toBe(false)
    expect(ApiFailures.isStatus({ kind: "invalid", status: 401, reason: "body" }, 401)).toBe(false)
    for (const kind of ["timeout", "network", "aborted", "unexpected"] as const) {
      expect(ApiFailures.isStatus({ kind }, 401)).toBe(false)
    }
  })
})
