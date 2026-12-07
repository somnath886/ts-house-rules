import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsBaseline } from "./docs-baseline.mjs"

let root
let file

const finding = (doc, rule, name = "X") => ({ doc, rule, name, message: "m" })
const writeBaseline = (value) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof value === "string" ? value : DocsBaseline.serialize(value))
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "docs-baseline-"))
  file = join(root, "tools", "house-docs-baseline.json")
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("DocsBaseline.read", () => {
  it("is empty without a file and refuses anything but an object of counts", () => {
    expect(DocsBaseline.read(file)).toEqual({})
    writeBaseline({ "a.md": { params: 1 } })
    expect(DocsBaseline.read(file)).toEqual({ "a.md": { params: 1 } })
    for (const bad of ["[]", "null", '{ "a.md": 1 }', '{ "a.md": { "params": -1 } }']) {
      writeBaseline(bad)
      expect(() => DocsBaseline.read(file)).toThrow(/must be an object of doc path to rule counts/)
    }
    writeBaseline("{")
    expect(() => DocsBaseline.read(file)).toThrow()
  })
})

describe("DocsBaseline.counts and compare", () => {
  const findings = [
    finding("b.md", "params"),
    finding("a.md", "signature"),
    finding("a.md", "codeblock"),
    finding("b.md", "params", "Y"),
  ]

  it("counts findings per doc and rule, sorted", () => {
    const counts = DocsBaseline.counts(findings)
    expect(counts).toEqual({ "a.md": { codeblock: 1, signature: 1 }, "b.md": { params: 2 } })
    expect(Object.keys(counts)).toEqual(["a.md", "b.md"])
    expect(Object.keys(counts["a.md"])).toEqual(["codeblock", "signature"])
  })

  it("reports a doc that got worse or is new, and a fix that is still baselined", () => {
    const counts = DocsBaseline.counts(findings)
    expect(DocsBaseline.compare(counts, counts)).toEqual({ over: [], fixed: [] })
    const baseline = { "b.md": { params: 1, description: 1 }, "gone.md": { codeblock: 2 } }
    expect(DocsBaseline.compare(baseline, counts)).toEqual({
      over: [
        { doc: "a.md", rule: "codeblock", count: 1, allowed: 0 },
        { doc: "a.md", rule: "signature", count: 1, allowed: 0 },
        { doc: "b.md", rule: "params", count: 2, allowed: 1 },
      ],
      fixed: [
        { doc: "b.md", rule: "description", count: 0, allowed: 1 },
        { doc: "gone.md", rule: "codeblock", count: 0, allowed: 2 },
      ],
    })
  })
})

describe("DocsBaseline.update", () => {
  it("only shrinks unless growing is allowed", () => {
    writeBaseline({ "a.md": { params: 2 } })
    expect(DocsBaseline.update(file, { "a.md": { params: 1 } })).toEqual({
      written: true,
      over: [],
    })
    expect(DocsBaseline.read(file)).toEqual({ "a.md": { params: 1 } })
    const grown = { "a.md": { params: 1 }, "b.md": { codeblock: 1 } }
    const refused = DocsBaseline.update(file, grown)
    expect(refused.written).toBe(false)
    expect(refused.over).toEqual([{ doc: "b.md", rule: "codeblock", count: 1, allowed: 0 }])
    expect(DocsBaseline.read(file)).toEqual({ "a.md": { params: 1 } })
    expect(DocsBaseline.update(file, grown, { allowGrow: true }).written).toBe(true)
    expect(DocsBaseline.read(file)).toEqual(grown)
    expect(readFileSync(file, "utf8")).toBe(
      '{\n  "a.md": {\n    "params": 1\n  },\n  "b.md": {\n    "codeblock": 1\n  }\n}\n',
    )
  })
})

describe("DocsBaseline.lines and summary", () => {
  const findings = [
    finding("packages/core/src/a.md", "params"),
    finding("packages/core/src/a.md", "params", "Y"),
    finding("scripts/dev/b.md", "codeblock"),
  ]
  const baseline = { "packages/core/src/a.md": { params: 1 }, "scripts/dev/b.md": { codeblock: 2 } }
  const compared = DocsBaseline.compare(baseline, DocsBaseline.counts(findings))

  it("prints the findings of what got worse, then the fixes to remove", () => {
    expect(DocsBaseline.lines({ findings, ...compared })).toEqual([
      "params packages/core/src/a.md X: m",
      "params packages/core/src/a.md Y: m",
      "worse  packages/core/src/a.md: params 2, baseline allows 1",
      `fixed  scripts/dev/b.md: codeblock 1, baseline still allows 2; run ${DocsBaseline.UPDATE}`,
    ])
    expect(DocsBaseline.lines({ findings, over: [], fixed: [], all: true })).toHaveLength(3)
  })

  it("sums problems by rule and baselined docs by area", () => {
    expect(DocsBaseline.summary(findings, baseline, compared)).toEqual([
      "house-docs-check: 3 finding(s) in 2 doc(s); 1 new or worse, 1 fixed but still baselined",
      "  by rule: codeblock 1, params 2",
      "  baselined docs: 2 (packages/core 1, scripts/dev 1)",
    ])
    expect(DocsBaseline.summary([], {}, { over: [], fixed: [] })).toEqual([])
  })
})
