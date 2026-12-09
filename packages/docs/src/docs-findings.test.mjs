import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsConfig } from "./docs-config.mjs"
import { DocsExports } from "./docs-exports.mjs"
import { DocsFormat } from "./docs-format.mjs"

const FILES = {
  "src/foo.ts": "export class Foo { static run() {} }\nexport const gone = 1\n",
  "src/foo.md": "# foo.ts\n\n## `Foo`\n\n## `Foo.run`\n\n## `Removed(x)`\n",
  "src/bar.tsx": "export function Bar() { return <p /> }\n",
  "src/bar.md": "# bar.tsx\n\n## `Bar`\n\n```tsx\n<Bar />\n```\n",
  "src/broken.ts": "export const = \n",
  "src/broken.md": "# broken.ts\n",
  "src/index.ts": 'export { Foo } from "./foo"\nexport * from "./bar"\n',
  "src/index.md": "# index.ts\n\nRe-exports `foo.ts` and `bar.tsx`.\n",
  "src/undocumented.ts": "export const x = 1\n",
  "src/orphan.md": "# orphan.ts\n",
  "src/twin.ts": "export const twin = 1\n",
  "src/twin.js": "export const twin = 1\n",
  "docs/guide.md": "# Guide\n",
}

let root

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "docs-findings-"))
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const lines = (config = DocsConfig.from({})) =>
  DocsFindings.run(root, config).map((finding) => DocsFormat.line(finding))

describe("DocsFindings.run", () => {
  it("reports every rule, one finding per problem, in the documented order", () => {
    expect(lines()).toEqual([
      "nodoc src/twin.md twin.js: the source has no sibling doc",
      "nodoc src/twin.md twin.ts: the source has no sibling doc",
      "nodoc src/undocumented.md undocumented.ts: the source has no sibling doc",
      "orphan src/orphan.md orphan.md: no source shares its name",
      "dup src/twin.md twin.js,twin.ts: sources share one base name and one doc; keep one per directory",
      "description src/bar.md Bar: no description before the code block",
      "signature src/bar.md Bar: the code block does not declare `Bar`",
      "parse src/broken.md broken.ts: Variable declaration expected.",
      "stale src/foo.md Removed: the heading names nothing the source exports",
      "undoc src/foo.md gone: export has no section and is not in the `## Constants` block",
      "constants src/foo.md gone: not declared in the `## Constants` code block",
      "description src/foo.md Foo: no description before the code block",
      "codeblock src/foo.md Foo: no code block with its declaration",
    ])
  })

  it("follows the config's barrels, roots and required docs", () => {
    const config = DocsConfig.from({
      docs: { roots: ["src"], requireDocs: [], barrels: [], standalone: [] },
    })
    const found = lines(config)
    expect(found.some((line) => line.startsWith("nodoc"))).toBe(false)
    expect(found).toContain(
      "undoc src/index.md Foo: export has no section and is not in the `## Constants` block",
    )
  })

  it("applies the configured rules to barrels", () => {
    const config = DocsConfig.from({ docs: { barrelRules: ["stale", "undoc"] } })
    expect(lines(config)).toContain(
      "undoc src/index.md Foo: export has no section and is not in the `## Constants` block",
    )
    expect(lines().some((line) => line.includes("src/index.md"))).toBe(false)
  })

  it("lists every rule once", () => {
    expect(DocsFindings.RULES).toEqual([
      "nodoc",
      "orphan",
      "dup",
      "parse",
      "stale",
      "undoc",
      "constants",
      "description",
      "codeblock",
      "codeblock-unparsed",
      "signature",
      "params",
    ])
    expect(DocsFindings.TREE_RULES).toEqual(["nodoc", "orphan", "dup"])
    expect(DocsFindings.DOC_RULES).toEqual(DocsFindings.RULES.slice(4))
    expect(DocsFindings.BARREL_RULES).toEqual(["stale"])
  })
})

describe("DocsFindings.tree and doc", () => {
  it("turns a collected tree into nodoc, orphan and dup findings", () => {
    const config = DocsConfig.from({})
    const tree = {
      undocumented: ["a/b.ts"],
      orphans: ["a/c.md"],
      duplicates: [["a/d.js", "a/d.ts"]],
    }
    expect(DocsFindings.tree(tree, config).map((finding) => DocsFormat.line(finding))).toEqual([
      "nodoc a/b.md b.ts: the source has no sibling doc",
      "orphan a/c.md c.md: no source shares its name",
      "dup a/d.md d.js,d.ts: sources share one base name and one doc; keep one per directory",
    ])
  })

  it("reports orphans in the headings format only inside the orphan dirs", () => {
    const tree = {
      undocumented: [],
      orphans: ["lib/kit/a.md", "lib/kit/deep/b.md", "lib/other/c.md", "lib/kitchen/d.md"],
      duplicates: [],
    }
    const orphans = (docs) =>
      DocsFindings.tree(tree, DocsConfig.from({ docs })).map((finding) => finding.doc)
    expect(orphans({ format: "headings" })).toEqual([])
    expect(orphans({ format: "headings", orphanDirs: ["./lib/kit/"] })).toEqual([
      "lib/kit/a.md",
      "lib/kit/deep/b.md",
    ])
    expect(orphans({ format: "headings", orphanDirs: ["."] })).toEqual(tree.orphans)
    expect(orphans({})).toEqual(tree.orphans)
    expect(orphans({ orphanDirs: ["lib/kit"] })).toEqual(tree.orphans)
    expect(DocsFindings.orphans(tree, { format: "headings" })).toEqual([])
  })

  it("checks one doc against its source text", () => {
    const parser = DocsExports.parser()
    const doc = (markdown) =>
      DocsFindings.doc({
        doc: "a.md",
        source: "a.ts",
        markdown,
        code: "export const A = 1\n",
        parser,
        languages: new Set(["ts"]),
        barrels: ["index"],
      })
    expect(doc("# a.ts\n\n## Constants\n\n```ts\nconst A: 1\n```\n")).toEqual([])
    expect(doc("# a.ts\n\n## Constants\n\n```js\nconst A = 1\n```\n").map((f) => f.rule)).toEqual([
      "undoc",
      "constants",
      "constants",
    ])
  })
})
