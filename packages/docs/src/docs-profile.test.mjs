import { describe, expect, it } from "vitest"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsConfig } from "./docs-config.mjs"
import { DocsExports } from "./docs-exports.mjs"
import { DocsProfile } from "./docs-profile.mjs"

const SOURCE = "export const LIMIT = 2\nexport class Plan {\n  static of() {}\n}\n"
const HOUSE_DOC =
  "# plan.ts\n\nLayer: `src` (pure). Plans.\n\n## Constants\n\n- `LIMIT`: rows.\n\n```ts\nconst LIMIT: 2\n```\n\n## `Plan`\n\nA plan.\n\n```ts\nclass Plan {\n  static of(): void\n}\n```\n\n- `of()`: makes one.\n"
const HEADINGS_DOC = "# plan.ts\n\n## `LIMIT`\n\nRows.\n\n## `Plan`\n\nUse `of`.\n"

const run = (markdown, format) =>
  DocsFindings.doc({
    doc: "src/plan.md",
    source: "src/plan.ts",
    markdown,
    code: SOURCE,
    parser: DocsExports.parser(),
    languages: new Set(["ts"]),
    barrels: [],
    format,
  }).map((finding) => `${finding.rule} ${finding.name}`)

describe("DocsProfile", () => {
  it("defaults to the house format and refuses an unknown name", () => {
    expect(DocsProfile.normalize(undefined)).toBe("house")
    expect(DocsProfile.normalize(null)).toBe("house")
    expect(DocsProfile.normalize("headings")).toBe("headings")
    expect(() => DocsProfile.normalize("loose", "x.mjs")).toThrow(
      "x.mjs: `docs.format` is one of house, headings",
    )
    expect(DocsConfig.from({}).format).toBe("house")
    expect(DocsConfig.from({ docs: { format: "headings" } }).format).toBe("headings")
  })

  it("says which checks a format runs", () => {
    expect(DocsProfile.constantsBlock("house")).toBe(true)
    expect(DocsProfile.formatRules("house")).toBe(true)
    expect(DocsProfile.treeRules("house")).toEqual(["nodoc", "orphan", "dup"])
    expect(DocsProfile.shadowedNeedDoc("house")).toBe(false)
    expect(DocsProfile.constantsBlock("headings")).toBe(false)
    expect(DocsProfile.formatRules("headings")).toBe(false)
    expect(DocsProfile.treeRules("headings")).toEqual(["nodoc"])
    expect(DocsProfile.shadowedNeedDoc("headings")).toBe(true)
    expect(DocsProfile.of(undefined)).toBe(DocsProfile.of("house"))
  })

  it("runs only nodoc on the tree in headings: no orphans, and a shadowed twin has no doc", () => {
    const tree = {
      undocumented: ["src/b.ts"],
      shadowed: ["src/a.mts"],
      orphans: ["src/notes.md"],
      duplicates: [["src/a.mts", "src/a.ts"]],
    }
    const rules = (format) =>
      DocsFindings.tree(tree, DocsConfig.from({ docs: { format } })).map(
        (finding) => `${finding.rule} ${finding.doc} ${finding.name}`,
      )
    expect(rules("house")).toEqual([
      "nodoc src/b.md b.ts",
      "orphan src/notes.md notes.md",
      "dup src/a.md a.mts,a.ts",
    ])
    expect(rules("headings")).toEqual(["nodoc src/b.md b.ts", "nodoc src/a.md a.mts"])
  })

  it("accepts a house doc in the house format and wants a heading per const in headings", () => {
    expect(run(HOUSE_DOC, "house")).toEqual([])
    expect(run(HOUSE_DOC, "headings")).toEqual(["undoc LIMIT"])
  })

  it("accepts a heading-per-export doc in headings and applies the format rules in house", () => {
    expect(run(HEADINGS_DOC, "headings")).toEqual([])
    const house = run(HEADINGS_DOC, "house")
    expect(house).toContain("constants LIMIT")
    expect(house).toContain("codeblock Plan")
  })

  it("still reports stale headings and unnamed methods in headings", () => {
    const doc = "# plan.ts\n\n## `LIMIT`\n\n## `Plan`\n\n## `Gone`\n"
    expect(run(doc, "headings")).toEqual(["stale Gone", "undoc Plan.of"])
  })
})
