import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { HouseBaseline } from "./baseline.mjs"

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-baseline-")))

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

describe("HouseBaseline", () => {
  it("reads a missing baseline as empty and refuses a malformed one", () => {
    expect(HouseBaseline.read(path.join(dir, "missing.json"))).toEqual([])
    const bad = path.join(dir, "bad.json")
    fs.writeFileSync(bad, '{"a":1}')
    expect(() => HouseBaseline.read(bad)).toThrow("a baseline is a JSON array of strings")
    fs.writeFileSync(bad, "[1]")
    expect(() => HouseBaseline.read(bad)).toThrow("a baseline is a JSON array of strings")
  })

  it("compares the actual lines with the baseline", () => {
    expect(HouseBaseline.compare(["a", "c"], ["a", "b"])).toEqual({ added: ["c"], fixed: ["b"] })
  })

  it("only shrinks unless growing is allowed", () => {
    expect(HouseBaseline.next(["a", "c"], ["b", "a"], false)).toEqual(["a"])
    expect(HouseBaseline.next(["c", "a", "a"], ["b"], true)).toEqual(["a", "c"])
  })

  it("splits comment lines into a count per file", () => {
    const { plain, comments } = HouseBaseline.split([
      "kebab src/useThing.ts",
      "comment src/a.ts:3",
      "comment src/a.ts:9",
      "comment src/b.ts x4",
      "comment src/b.ts:2",
      "kebab src/useThing.ts",
    ])
    expect(plain).toEqual(["kebab src/useThing.ts"])
    expect([...comments]).toEqual([
      ["src/a.ts", { count: 2, lines: [3, 9] }],
      ["src/b.ts", { count: 5, lines: [2] }],
    ])
    expect(HouseBaseline.entry("src/a.ts", 2)).toBe("comment src/a.ts x2")
  })

  it("lists comment lines in numeric order, whatever order they arrive in", () => {
    const actual = ["comment src/a.ts:10", "comment src/a.ts:100", "comment src/a.ts:9", "kebab b"]
    expect(HouseBaseline.compare(actual, []).added).toEqual([
      "comment src/a.ts:9",
      "comment src/a.ts:10",
      "comment src/a.ts:100",
      "kebab b",
    ])
    expect(HouseBaseline.compare(actual, ["comment src/a.ts x1"]).added).toEqual([
      "comment src/a.ts x3 (lines 9, 10, 100; the baseline allows 1)",
      "kebab b",
    ])
    expect(
      ["comment b.ts:2", "comment a.ts:10", "x", "comment a.ts:9"].sort(HouseBaseline.order),
    ).toEqual(["comment a.ts:9", "comment a.ts:10", "comment b.ts:2", "x"])
    expect(HouseBaseline.order("a", "a")).toBe(0)
  })

  it("does not see two comments swapped inside one file", () => {
    const baseline = ["comment src/a.ts x1"]
    expect(HouseBaseline.compare(["comment src/a.ts:3"], baseline)).toEqual({
      added: [],
      fixed: [],
    })
    expect(HouseBaseline.compare(["comment src/a.ts:40"], baseline)).toEqual({
      added: [],
      fixed: [],
    })
  })

  it("keys comments by file and count, so a moved comment is neither new nor fixed", () => {
    const baseline = ["comment src/a.ts x2", "kebab src/useThing.ts"]
    const moved = ["comment src/a.ts:4", "comment src/a.ts:10", "kebab src/useThing.ts"]
    expect(HouseBaseline.compare(moved, baseline)).toEqual({ added: [], fixed: [] })
    expect(HouseBaseline.next(moved, baseline, false)).toEqual(baseline)
  })

  it("reports a file with more comments than allowed, and one with fewer as fixed", () => {
    const baseline = ["comment src/a.ts x2", "comment src/gone.ts x1"]
    const actual = [
      "comment src/a.ts:1",
      "comment src/a.ts:4",
      "comment src/a.ts:10",
      "comment src/new.ts:7",
      "comment src/new.ts:8",
    ]
    expect(HouseBaseline.compare(actual, baseline)).toEqual({
      added: [
        "comment src/a.ts x3 (lines 1, 4, 10; the baseline allows 2)",
        "comment src/new.ts:7",
        "comment src/new.ts:8",
      ],
      fixed: ["comment src/gone.ts x1 (now 0)"],
    })
    expect(HouseBaseline.compare(["comment src/a.ts:1"], baseline).fixed).toEqual([
      "comment src/a.ts x2 (now 1)",
      "comment src/gone.ts x1 (now 0)",
    ])
    expect(HouseBaseline.compare(["comment src/a.ts x3"], baseline).added).toEqual([
      "comment src/a.ts x3 (the baseline allows 2)",
    ])
    expect(HouseBaseline.next(actual, baseline, false)).toEqual(["comment src/a.ts x2"])
    expect(HouseBaseline.next(actual, baseline, true)).toEqual([
      "comment src/a.ts x3",
      "comment src/new.ts x2",
    ])
    expect(HouseBaseline.next(["comment src/a.ts:1"], baseline, false)).toEqual([
      "comment src/a.ts x1",
    ])
  })

  it("reads an old line-keyed baseline as counts and migrates it on the next update", () => {
    const old = ["comment src/a.ts:3", "comment src/a.ts:9", "missing-test src/b.ts"]
    const shifted = ["comment src/a.ts:4", "comment src/a.ts:10", "missing-test src/b.ts"]
    expect(HouseBaseline.compare(shifted, old)).toEqual({ added: [], fixed: [] })
    expect(HouseBaseline.next(shifted, old, false)).toEqual([
      "comment src/a.ts x2",
      "missing-test src/b.ts",
    ])
    expect(HouseBaseline.compare([...shifted, "comment src/a.ts:20"], old).added).toEqual([
      "comment src/a.ts x3 (lines 4, 10, 20; the baseline allows 2)",
    ])
  })

  it("writes a sorted JSON array with a trailing newline", () => {
    const file = path.join(dir, HouseBaseline.FILE)
    HouseBaseline.write(file, ["a", "b"])
    expect(fs.readFileSync(file, "utf8")).toBe('[\n  "a",\n  "b"\n]\n')
    expect(HouseBaseline.read(file)).toEqual(["a", "b"])
  })
})
