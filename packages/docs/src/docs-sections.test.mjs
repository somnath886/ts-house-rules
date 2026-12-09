import { describe, expect, it } from "vitest"
import { DocsSections } from "./docs-sections.mjs"

const DOC = [
  "# x.ts",
  "",
  "Layer: x.",
  "",
  "## Constants",
  "",
  "```ts",
  "const A: 1",
  "export const B: 2",
  "```",
  "",
  "## `Store` (default export)",
  "",
  "Keeps things.",
  "",
  "````md",
  "## `Fake`",
  "```ts",
  "inside",
  "```",
  "````",
  "",
  "```ts",
  "class Store {}",
  "```",
  "",
  "- `of(plan)`: makes one.",
  "  - `plan`: the plan.",
  "- `set`: a field.",
  "- `keeps(column, used)`: whether it stays.",
  "  - `set`: not a member start, it is indented.",
  "  - `used`: keys.",
  "",
  "### Example",
  "",
  "after the heading",
  "",
  "## `wallet(text, input)`",
  "",
  "```sh",
  "not a declaration",
  "```",
  "",
  "## Tests",
].join("\n")

describe("DocsSections.parse", () => {
  it("splits level-two sections outside fences and names the backticked ones", () => {
    const sections = DocsSections.parse(DOC)
    expect(sections.map((section) => [section.title, section.name])).toEqual([
      ["Constants", null],
      ["`Store` (default export)", "Store"],
      ["`wallet(text, input)`", "wallet"],
      ["Tests", null],
    ])
    expect(
      sections[1].items.filter((item) => item.kind === "code").map((item) => item.lang),
    ).toEqual(["md", "ts"])
  })

  it("keeps an unclosed fence as a code block to the end", () => {
    const [section] = DocsSections.parse("## `A`\n\n```ts\nconst a: 1\n")
    expect(section.items.at(-1)).toEqual({ kind: "code", lang: "ts", text: "const a: 1\n" })
  })
})

describe("DocsSections blocks and prose", () => {
  const [, store, wallet] = DocsSections.parse(DOC)

  it("finds the first declaration block, skipping other languages", () => {
    expect(store.items[DocsSections.declarationAt(store)].text).toBe("class Store {}")
    expect(DocsSections.declarationAt(wallet)).toBe(-1)
    expect(DocsSections.codeBlocks(store)).toHaveLength(1)
  })

  it("tells whether prose comes before the declaration block", () => {
    expect(DocsSections.hasProse(store)).toBe(true)
    expect(DocsSections.hasProse(wallet)).toBe(false)
    expect(DocsSections.hasProse(DocsSections.parse("## `A`\n\n### Sub\n\n```ts\nx\n```")[0])).toBe(
      false,
    )
  })

  it("lists the prose after the declaration block, headings included and code left out", () => {
    const after = DocsSections.after(store)
    expect(after).toContain("- `of(plan)`: makes one.")
    expect(after).toContain("### Example")
    expect(after.some((line) => line.includes("class Store"))).toBe(false)
  })
})

describe("DocsSections.describes", () => {
  it("needs the name as its own span, optionally typed, defaulted, spread or called", () => {
    for (const span of [
      "`used`",
      "`used?`",
      "`...used`",
      "`used: Set`",
      "`used = []`",
      "`used(x)`",
    ]) {
      expect(DocsSections.describes([`- ${span}: x`], "used")).toBe(true)
    }
    for (const span of ["`keeps(column, used)`", "`usedKeys`", "`plan.used`", "used"]) {
      expect(DocsSections.describes([`- ${span}: x`], "used")).toBe(false)
    }
  })
})

describe("DocsSections.regions", () => {
  it("gives each member the lines under its top-level bullet", () => {
    const regions = DocsSections.regions(DocsSections.after(DocsSections.parse(DOC)[1]), "Store", [
      "of",
      "set",
      "keeps",
    ])
    expect(regions.get("of")).toEqual(["  - `plan`: the plan."])
    expect(regions.get("keeps")).toEqual([
      "  - `set`: not a member start, it is indented.",
      "  - `used`: keys.",
      "",
    ])
    expect(regions.get("set")).toEqual([])
  })

  it("reads heading starts, owner prefixes and constructors", () => {
    expect(DocsSections.starts("### `Store.of(plan)`", "Store")).toBe("of")
    expect(DocsSections.starts("- `static of(plan)`: x", "Store")).toBe("of")
    expect(DocsSections.starts("- `new Store(options)`: x", "Store")).toBe("constructor")
    expect(DocsSections.starts("- plain text", "Store")).toBe(null)
  })
})

describe("DocsSections constants", () => {
  it("lists the consts declared in the Constants code blocks", () => {
    expect([...DocsSections.constantNames(DOC)]).toEqual(["A", "B"])
    expect(DocsSections.declared("const A: 1\n  let b = 2\nfunction c(): void")).toEqual(["A", "b"])
  })
})

describe("DocsSections languages", () => {
  it("accepts only the given code-block languages", () => {
    const [section] = DocsSections.parse("## `A`\n\nA.\n\n```js\nconst a = 1\n```\n")
    expect(DocsSections.declarationAt(section)).toBe(3)
    expect(DocsSections.declarationAt(section, new Set(["ts"]))).toBe(-1)
    expect(DocsSections.codeBlocks(section, new Set(["ts"]))).toEqual([])
    expect([
      ...DocsSections.constantNames("## Constants\n\n```js\nconst A = 1\n```", new Set(["ts"])),
    ]).toEqual([])
  })
})
