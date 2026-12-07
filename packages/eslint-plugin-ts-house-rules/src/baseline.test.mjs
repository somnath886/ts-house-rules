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

  it("writes a sorted JSON array with a trailing newline", () => {
    const file = path.join(dir, HouseBaseline.FILE)
    HouseBaseline.write(file, ["a", "b"])
    expect(fs.readFileSync(file, "utf8")).toBe('[\n  "a",\n  "b"\n]\n')
    expect(HouseBaseline.read(file)).toEqual(["a", "b"])
  })
})
