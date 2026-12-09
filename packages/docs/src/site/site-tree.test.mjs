import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { DocsConfig } from "../docs-config.mjs"
import { DocsTree } from "../docs-tree.mjs"
import { SiteTree } from "./site-tree.mjs"

const FILES = {
  "packages/core/package.json": '{ "name": "@kit/core", "description": "The model." }',
  "packages/widgets/package.json": "{}",
  "packages/notes/readme.txt": "no manifest",
  "packages/core/src/a.ts": "export const a = 1",
  "packages/core/src/a.md": "# a.ts",
  "packages/core/src/a.test.ts": "",
  "packages/core/src/b.ts": "export const b = 1",
  "packages/core/src/dup.ts": "export const dup = 1",
  "packages/core/src/dup.mts": "export const dup = 1",
  "packages/core/src/dup.md": "# dup.ts",
  "apps/playground/package.json": '{ "name": "@kit/playground" }',
  "apps/playground/src/lib/c.ts": "export const c = 1",
  "apps/playground/src/lib/README.md": "# readme",
  "apps/playground/src/app/page.tsx": "export default function Page() {}",
  "apps/playground/src/app/page.md": "# page.tsx",
  "packages/widgets/src/Card.tsx": "export function Card() {}",
  "packages/widgets/src/Card.md": "# Card.tsx",
  "packages/core/src/global.d.ts": "",
  "docs/guide.md": "# guide",
  "docs/tool.ts": "",
  "packages/core/node_modules/x.ts": "",
  "packages/core/.hidden/y.ts": "",
  "packages/core/dist/built.js": "",
  "scripts/local/private.mjs": "",
  "scripts/local/private.md": "",
  "scripts/dev/tool.mjs": "",
  "tools/outside.ts": "",
}
const docs = {
  roots: ["packages", "apps", "scripts"],
  guides: ["docs"],
  skipDirs: ["node_modules", "dist"],
  privateDirs: ["scripts/local"],
  ignore: [],
  standalone: [],
  routes: { under: ["**/app"] },
}
const config = DocsConfig.from({ docs })

let root

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "site-tree-"))
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

const pagesOf = (given = config, scope = null) =>
  SiteTree.pages(DocsTree.collect(root, given), given, scope)

describe("SiteTree.pages", () => {
  it("lists every doc of the shared tree in walk order and titles route files", () => {
    const pages = pagesOf()
    expect(pages.map((page) => [page.page, page.source, page.title, page.guide])).toEqual([
      ["packages/core/src/a.ts.html", "packages/core/src/a.ts", "a.ts", false],
      ["packages/core/src/dup.ts.html", "packages/core/src/dup.ts", "dup.ts", false],
      ["packages/widgets/src/Card.tsx.html", "packages/widgets/src/Card.tsx", "Card.tsx", false],
      [
        "apps/playground/src/app/page.tsx.html",
        "apps/playground/src/app/page.tsx",
        "/ · page.tsx",
        false,
      ],
      ["apps/playground/src/lib/README.md.html", null, "README.md", false],
      ["docs/guide.md.html", null, "guide.md", true],
    ])
    expect(pages[0]).toEqual({
      page: "packages/core/src/a.ts.html",
      doc: "packages/core/src/a.md",
      source: "packages/core/src/a.ts",
      title: "a.ts",
      dir: "packages/core/src",
      guide: false,
    })
    expect(pages.some((page) => page.doc.startsWith("scripts/local"))).toBe(false)
  })

  it("keeps only the pages inside a scope, in the scope's order", () => {
    const pages = pagesOf(config, ["packages/widgets", "packages/core"])
    expect(pages.map((page) => page.doc)).toEqual([
      "packages/widgets/src/Card.md",
      "packages/core/src/a.md",
      "packages/core/src/dup.md",
    ])
    const tree = DocsTree.collect(root, config)
    expect(SiteTree.sources(tree, ["packages/widgets"])).toEqual(["packages/widgets/src/Card.tsx"])
    expect(SiteTree.sources(tree)).toEqual(tree.sources)
  })

  it("orders paths folder by folder, as a walk does", () => {
    const order = SiteTree.walkOrder(["b", "a"])
    expect(["a/x-y.md", "a/x/z.md", "b/q.md", "c.md"].sort(order)).toEqual([
      "b/q.md",
      "a/x/z.md",
      "a/x-y.md",
      "c.md",
    ])
  })

  it("reads the undocumented sources from the check's nodoc findings", () => {
    expect(
      SiteTree.undocumented([
        { rule: "nodoc", doc: "src/a.md", name: "a.ts", message: "" },
        { rule: "stale", doc: "src/b.md", name: "B", message: "" },
      ]),
    ).toEqual(["src/a.ts"])
  })
})

describe("SiteTree packages", () => {
  it("finds every folder with a package.json under a pattern, and a named folder", () => {
    const packages = SiteTree.packages(root, ["packages/*", "apps/playground"], config)
    expect(packages).toEqual([
      { key: "core", dir: "packages/core", name: "@kit/core", description: "The model." },
      { key: "widgets", dir: "packages/widgets", name: "widgets", description: "" },
      { key: "playground", dir: "apps/playground", name: "@kit/playground", description: "" },
    ])
    expect(SiteTree.packages(root, [], config)).toEqual([])
    expect(() => SiteTree.packages(root, ["missing/*"], config)).toThrow(
      'docs.site.packages: "missing/*" matches no folder with a package.json',
    )
    expect(() => SiteTree.packages(root, ["tools"], config)).toThrow(
      'docs.site.packages: "tools" matches no folder with a package.json',
    )
    expect(() => SiteTree.packages(root, ["packages/*", "packages/core"], config)).toThrow(
      "two packages share the folder name core",
    )
    const narrow = DocsConfig.from({ docs: { ...docs, roots: ["apps"] } })
    expect(() => SiteTree.packages(root, ["packages/*"], narrow)).toThrow(
      "docs.site.packages: packages/core is outside docs.roots",
    )
    expect(SiteTree.scope(["packages/*", "apps/playground"])).toEqual([
      "packages",
      "apps/playground",
    ])
    expect(SiteTree.packageOf("packages/core/src/a.ts", packages).key).toBe("core")
    expect(SiteTree.packageOf("packages/corex/a.ts", packages)).toBeNull()
  })

  it("descends through folders that only hold one folder", () => {
    const dirs = SiteTree.directories(pagesOf())
    expect(SiteTree.top(dirs, "packages/core")).toBe("packages/core/src")
    expect(SiteTree.top(dirs, "packages")).toBe("packages")
    expect(SiteTree.top(dirs, "apps")).toBe("apps/playground/src")
    expect(SiteTree.top(dirs, "packages/theme")).toBe("packages/theme")
  })
})

describe("SiteTree.directories and coverage", () => {
  it("builds the directory tree with every ancestor", () => {
    const dirs = SiteTree.directories(pagesOf())
    expect([...dirs.get("").dirs].sort()).toEqual(["apps", "docs", "packages"])
    expect([...dirs.get("packages").dirs].sort()).toEqual(["packages/core", "packages/widgets"])
    expect(dirs.get("packages/core/src").pages.map((page) => page.title)).toEqual([
      "a.ts",
      "dup.ts",
    ])
  })

  it("counts coverage per area and the missing docs inside the required folders", () => {
    const tree = DocsTree.collect(root, config)
    expect(SiteTree.coverage(tree.sources, tree.undocumented, ["packages/core"])).toEqual([
      { area: "apps/playground", sources: 2, documented: 1, requiredMissing: 0 },
      { area: "packages/core", sources: 4, documented: 3, requiredMissing: 1 },
      { area: "packages/widgets", sources: 1, documented: 1, requiredMissing: 0 },
      { area: "scripts/dev", sources: 1, documented: 0, requiredMissing: 0 },
    ])
    expect(SiteTree.coverage(tree.sources, tree.undocumented)[1].requiredMissing).toBe(0)
  })
})
