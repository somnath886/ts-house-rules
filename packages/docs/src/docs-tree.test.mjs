import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { DocsConfig } from "./docs-config.mjs"
import { DocsTree } from "./docs-tree.mjs"

const FILES = {
  "package.json": "{}",
  "vite.config.ts": "",
  "README.md": "# readme",
  "src/a.ts": "export const a = 1",
  "src/a.md": "# a.ts",
  "src/a.test.ts": "",
  "src/b.ts": "export const b = 1",
  "src/dup.ts": "export const dup = 1",
  "src/dup.mts": "export const dup = 1",
  "src/dup.md": "# dup.ts",
  "src/ui/Card.tsx": "export function Card() {}",
  "src/ui/Card.md": "# Card.tsx",
  "src/ui/orphan.md": "# orphan",
  "src/ui/CHANGELOG.md": "# changes",
  "src/global.d.ts": "",
  "src/node_modules/x.ts": "",
  "src/.hidden/y.ts": "",
  "src/__snapshots__/a.test.ts.snap": "",
  "src/local/private.ts": "",
  "dist/built.js": "",
  "docs/guide.md": "# guide",
  "docs/tool.ts": "",
  "scripts/tool.mjs": "",
}

let root

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "docs-tree-"))
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

const config = (docs = {}) => DocsConfig.from({ docs: { privateDirs: ["src/local"], ...docs } })

describe("DocsTree.walk and files", () => {
  it("walks in sorted order, skipping dot folders, skipDirs, private dirs and ignored files", () => {
    expect(DocsTree.walk(root, "src", config())).toEqual([
      "src/a.md",
      "src/a.test.ts",
      "src/a.ts",
      "src/b.ts",
      "src/dup.md",
      "src/dup.mts",
      "src/dup.ts",
      "src/global.d.ts",
      "src/ui/CHANGELOG.md",
      "src/ui/Card.md",
      "src/ui/Card.tsx",
      "src/ui/orphan.md",
    ])
    expect(DocsTree.walk(root, "missing", config())).toEqual([])
    expect(DocsTree.walk(root, "", config())).toContain("README.md")
    expect(DocsTree.walk(root, "", config())).not.toContain("vite.config.ts")
  })

  it("merges overlapping roots and the guides once, in path order", () => {
    const files = DocsTree.files(root, config({ roots: ["src/ui", "src", "scripts"] }))
    expect(files.filter((file) => file === "src/ui/Card.tsx")).toHaveLength(1)
    expect(files.at(-1)).toBe("src/ui/orphan.md")
    expect(files.slice(0, 3)).toEqual(["docs/guide.md", "docs/tool.ts", "scripts/tool.mjs"])
    expect(DocsTree.files(root, config({ roots: ["src/ui"], guides: [] }))).toEqual([
      "src/ui/CHANGELOG.md",
      "src/ui/Card.md",
      "src/ui/Card.tsx",
      "src/ui/orphan.md",
    ])
  })

  it("never walks a docs-site output: the configured folder or any folder with the marker", () => {
    const out = mkdtempSync(join(tmpdir(), "docs-tree-out-"))
    const put = (file, text = "") => {
      mkdirSync(dirname(join(out, file)), { recursive: true })
      writeFileSync(join(out, file), text)
    }
    try {
      put("src/a.ts", "export const a = 1")
      put("src/a.md", "# a.ts")
      put("docs-site/.docs-site", "marker")
      put("docs-site/assets/docs.js", "export const x = 1")
      put("docs-site/src/a.ts.html", "<html>")
      put("src/elsewhere/.docs-site", "marker")
      put("src/elsewhere/assets/search.js", "window.X = 1")
      put("site-out/assets/nav.js", "window.Y = 1")
      const plain = config({ roots: ["."], guides: [] })
      expect(DocsTree.files(out, plain)).toEqual(["site-out/assets/nav.js", "src/a.md", "src/a.ts"])
      const site = { ...plain, site: { out: "site-out" } }
      expect(DocsTree.files(out, site)).toEqual(["src/a.md", "src/a.ts"])
      expect(DocsTree.walk(out, "docs-site", plain)).toEqual([])
      expect(DocsTree.isSiteOutput(out, "src", plain)).toBe(false)
      expect(DocsTree.isSiteOutput(out, "site-out/assets", site)).toBe(true)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })
})

describe("DocsTree.collect", () => {
  it("pairs docs with sources and lists undocumented sources, orphans and duplicates", () => {
    const tree = DocsTree.collect(root, config())
    expect(tree.sources).toEqual([
      "scripts/tool.mjs",
      "src/a.ts",
      "src/b.ts",
      "src/dup.mts",
      "src/dup.ts",
      "src/ui/Card.tsx",
    ])
    expect(tree.docs).toEqual([
      { doc: "src/a.md", source: "src/a.ts" },
      { doc: "src/dup.md", source: "src/dup.ts" },
      { doc: "src/ui/Card.md", source: "src/ui/Card.tsx" },
    ])
    expect(tree.undocumented).toEqual(["scripts/tool.mjs", "src/b.ts"])
    expect(tree.orphans).toEqual(["src/ui/orphan.md"])
    expect(tree.duplicates).toEqual([["src/dup.mts", "src/dup.ts"]])
    expect(tree.shadowed).toEqual(["src/dup.mts"])
    expect(tree.files).toContain("docs/guide.md")
    expect(tree.pages).toContainEqual({ doc: "docs/guide.md", source: null, guide: true })
    expect(tree.pages).toContainEqual({ doc: "src/ui/orphan.md", source: null, guide: false })
    expect(tree.pages).toContainEqual({ doc: "src/a.md", source: "src/a.ts", guide: false })
    expect(tree.pages.map((entry) => entry.doc)).toEqual([
      "README.md",
      "docs/guide.md",
      "src/a.md",
      "src/dup.md",
      "src/ui/CHANGELOG.md",
      "src/ui/Card.md",
      "src/ui/orphan.md",
    ])
  })

  it("asks for docs only under requireDocs and walks only the roots", () => {
    const tree = DocsTree.collect(root, config({ roots: ["src", "scripts"], requireDocs: ["src"] }))
    expect(tree.undocumented).toEqual(["src/b.ts"])
    expect(tree.sources).toContain("scripts/tool.mjs")
    const only = DocsTree.collect(root, config({ roots: ["src/ui"] }))
    expect(only.sources).toEqual(["src/ui/Card.tsx"])
    expect(only.orphans).toEqual(["src/ui/orphan.md"])
  })
})

describe("DocsTree helpers", () => {
  it("names areas by their first two segments and orders strings by code unit", () => {
    expect(DocsTree.area("packages/core/src/x.md")).toBe("packages/core")
    expect(DocsTree.area("src/x.md")).toBe("src")
    expect(DocsTree.area("x.md")).toBe("x.md")
    expect(["b", "B", "a"].sort(DocsTree.order)).toEqual(["B", "a", "b"])
    expect(DocsTree.order("a", "a")).toBe(0)
  })

  it("groups only sources that share a stem", () => {
    expect(DocsTree.duplicates(["a/x.ts", "a/x.tsx", "b/x.ts"], config())).toEqual([
      ["a/x.ts", "a/x.tsx"],
    ])
  })
})
