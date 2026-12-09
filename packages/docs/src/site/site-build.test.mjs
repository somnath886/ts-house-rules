import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsFindings } from "../docs-findings.mjs"
import { DocsConfig } from "../docs-config.mjs"
import { SiteBuild } from "./site-build.mjs"
import { SiteHtml } from "./site-html.mjs"
import { SiteTree } from "./site-tree.mjs"

const FILES = {
  "packages/a/package.json": '{ "name": "@kit/a", "description": "Package <a>." }',
  "packages/b/package.json": '{ "name": "@kit/b" }',
  "packages/c/package.json": "{}",
  "packages/a/foo.ts":
    "export class KitFoo { static run() {} }\nexport const gone = 1\nexport const LIMIT = 2\n",
  "packages/a/foo.md":
    "# foo.ts\n\nLayer: `packages/a` (shared, pure). Uses `KitBar` and `packages/legacy/old.ts`, not `apps/frontend/gone.ts` or `scripts/dev/tool.mjs`.\n\n## Constants\n\n```ts\nconst LIMIT: 2\n```\n\n## `KitFoo`\n\n## `KitFoo.run`\n\n## `Removed`\n",
  "packages/b/bar.tsx": "export function KitBar() { return <p /> }\n",
  "packages/b/bar.md": "# bar.tsx\n\n## `KitBar`\n\n```tsx\n<KitBar />\n```\n",
  "packages/b/broken.ts": "export const = \n",
  "packages/b/broken.md": "# broken.ts\n",
  "packages/c/undocumented.ts": "export const x = 1\n",
  "packages/c/orphan.md": "# orphan.ts\n",
  "docs/guide.md": "# Guide\n\nSee `packages/a/foo.ts` and `public/logo.svg`.\n",
  "public/logo.svg": "<svg/>",
  "apps/web/app/page.tsx": "export default function Page() {}\n",
  "apps/web/app/page.md": "# page.tsx\n\n## `Page`\n",
  "next.config.ts": 'export default { pageExtensions: ["tsx", "md"] }\n',
}
const BASE = {
  roots: ["packages", "apps"],
  guides: ["docs"],
  ignore: [],
  standalone: [],
  routes: { under: ["**/app"] },
}
const byPackage = DocsConfig.from({
  docs: { ...BASE, site: { name: "Kit", packages: ["packages/*"] } },
})
const oneTree = DocsConfig.from({
  docs: {
    ...BASE,
    format: "headings",
    next: { pageExtensions: true },
    site: { name: "web", linkRoots: ["public"], requiredDirs: ["packages/c"] },
  },
})
const now = () => new Date("2026-01-02T03:04:05.678Z")

let root

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "site-build-"))
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const read = (file) => readFileSync(join(root, "docs-site", file), "utf8")
const has = (file) => existsSync(join(root, "docs-site", file))

describe("SiteBuild.outDir", () => {
  it("only accepts a folder inside the repository that is empty or its own", () => {
    expect(SiteBuild.outDir(root)).toBe(join(root, "docs-site"))
    expect(() => SiteBuild.outDir(root, ".")).toThrow(/inside the repository/)
    expect(() => SiteBuild.outDir(root, "..")).toThrow(/inside the repository/)
    expect(() => SiteBuild.outDir(root, "/tmp")).toThrow(/inside the repository/)
    expect(() => SiteBuild.outDir(root, "packages")).toThrow(/not created by the docs build/)
    mkdirSync(join(root, "empty"))
    expect(SiteBuild.outDir(root, "empty")).toBe(join(root, "empty"))
  })
})

describe("one finding engine", () => {
  it("reports exactly what DocsFindings.run reports, in both layouts", async () => {
    for (const config of [byPackage, oneTree]) {
      const expected = DocsFindings.run(root, config)
      const result = await SiteBuild.build({ root, config, now })
      expect(result.findings).toEqual(expected)
      const report = read("report.html")
      for (const finding of expected) {
        expect(report, `${finding.rule} ${finding.doc}`).toContain(SiteHtml.escape(finding.name))
      }
    }
  })

  it("lets the Constants block cover a const in the house format only", () => {
    const house = SiteBuild.collect(root, byPackage, byPackage.site).findings
    const headings = SiteBuild.collect(root, oneTree, oneTree.site).findings
    const names = (findings, rule) =>
      findings.filter((finding) => finding.rule === rule).map((finding) => finding.name)
    expect(names(house, "undoc")).toEqual(["gone"])
    expect(names(headings, "undoc")).toEqual(["gone", "LIMIT"])
    expect(names(house, "orphan")).toEqual(["orphan.md"])
    expect(names(headings, "orphan")).toEqual([])
    expect(names(headings, "guard")).toEqual(["page.md"])
    expect(names(house, "guard")).toEqual([])
  })
})

describe("the site's own output", () => {
  it("is never walked: checking before, after one build and after two gives the same result", async () => {
    for (const config of [byPackage, oneTree]) {
      const before = DocsFindings.run(root, config)
      await SiteBuild.build({ root, config, now })
      expect(has("assets/docs.js")).toBe(true)
      expect(DocsFindings.run(root, config)).toEqual(before)
      const again = await SiteBuild.build({ root, config, now })
      expect(again.findings).toEqual(before)
      expect(DocsFindings.run(root, config)).toEqual(before)
    }
  })

  it("is skipped by its marker when built inside a root under another name", async () => {
    const before = DocsFindings.run(root, oneTree)
    await SiteBuild.build({ root, config: oneTree, out: "packages/site-copy", now })
    expect(existsSync(join(root, "packages/site-copy/assets/search.js"))).toBe(true)
    expect(DocsFindings.run(root, oneTree)).toEqual(before)
    const second = await SiteBuild.build({ root, config: oneTree, out: "packages/site-copy", now })
    expect(second.findings).toEqual(before)
    expect(second.totals.pages).toBe(6)
  })
})

describe("site config at build time", () => {
  it("names docs.site.packages when a pattern finds no package or one lies outside the roots", async () => {
    const none = DocsConfig.from({ docs: { ...BASE, site: { packages: ["libs/*"] } } })
    await expect(SiteBuild.build({ root, config: none })).rejects.toThrow(
      'docs.site.packages: "libs/*" matches no folder with a package.json',
    )
    const outside = DocsConfig.from({
      docs: { ...BASE, roots: ["apps"], site: { packages: ["packages/*"] } },
    })
    await expect(SiteBuild.build({ root, config: outside })).rejects.toThrow(
      "docs.site.packages: packages/a is outside docs.roots",
    )
    expect(has("index.html")).toBe(false)
  })
})

describe("SiteBuild.sourceHref", () => {
  it("links to the editor by default and to a base URL when given", () => {
    expect(SiteBuild.sourceHref("/repo", "packages/a.ts", null)).toBe(
      "vscode://file/repo/packages/a.ts",
    )
    expect(SiteBuild.sourceHref("/repo", "packages/a.ts", "https://host/blob/main/")).toBe(
      "https://host/blob/main/packages/a.ts",
    )
  })
})

describe("SiteBuild.build by package", () => {
  it("collects only the packages' pages, with no guides", () => {
    const { packages, pages, tree, findings, scope } = SiteBuild.collect(
      root,
      byPackage,
      byPackage.site,
    )
    expect(packages.map((pkg) => [pkg.key, pkg.name])).toEqual([
      ["a", "@kit/a"],
      ["b", "@kit/b"],
      ["c", "c"],
    ])
    expect(scope).toEqual(["packages/a", "packages/b", "packages/c"])
    expect(pages.map((page) => page.doc)).toEqual([
      "packages/a/foo.md",
      "packages/b/bar.md",
      "packages/b/broken.md",
      "packages/c/orphan.md",
    ])
    const sources = SiteTree.sources(tree, scope)
    expect(
      SiteBuild.cards(packages, sources, SiteTree.undocumented(findings)).map((card) => [
        card.key,
        card.sources,
        card.documented,
      ]),
    ).toEqual([
      ["a", 1, 1],
      ["b", 2, 2],
      ["c", 1, 0],
    ])
  })

  it("writes a home, a page per package, its docs and folders, the report and the assets", async () => {
    const result = await SiteBuild.build({ root, config: byPackage, now })
    expect(result.totals).toEqual({
      packages: 3,
      pages: 4,
      sources: 4,
      documented: 3,
      undocumented: 1,
      stale: 1,
      findings: result.findings.length,
      missing: 1,
      builtAt: "2026-01-02T03:04:05Z",
    })
    for (const file of [
      ".docs-site",
      "index.html",
      "report.html",
      "packages/a/index.html",
      "packages/c/index.html",
      "packages/a/foo.ts.html",
      "packages/b/bar.tsx.html",
      "assets/docs.css",
      "assets/docs.js",
      "assets/packages.js",
      "assets/nav-a.js",
      "assets/nav-c.js",
      "assets/search.js",
    ]) {
      expect(has(file), file).toBe(true)
    }
    for (const file of [
      "packages/index.html",
      "docs/guide.md.html",
      "apps/web/app/page.tsx.html",
      "assets/nav.js",
    ]) {
      expect(has(file), file).toBe(false)
    }
    const foo = read("packages/a/foo.ts.html")
    expect(foo).toContain('data-package="a"')
    expect(foo).toContain('<script src="../../assets/nav-a.js"></script>')
    expect(foo).toContain(
      '<a href="../../index.html">Packages</a><span class="sep" aria-hidden="true">/</span><a href="index.html">@kit/a</a></nav>',
    )
    expect(foo).toContain('<a href="../b/bar.tsx.html#KitBar" class="sym"><code>KitBar</code></a>')
    expect(foo).toContain('class="gone"')
    expect(foo).toContain("<code>apps/frontend/gone.ts</code>")
    expect(foo).toContain("<strong>Stale headings</strong><p><code>Removed</code>")
    expect(foo).toContain(
      '<span class="chip chip-green">shared</span><span class="chip chip-green">pure</span>',
    )
    expect(foo).toContain('<section class="sec sec-symbol"><h2 id="KitFoo">')
    expect(foo).toContain("<title>foo.ts · Kit docs</title>")
    expect(read("packages/b/bar.tsx.html")).toContain('<div class="codeblock">')
    expect(read(".docs-site")).toBe(SiteBuild.MARKER_TEXT)
    const home = read("index.html")
    expect(home.match(/class="card pkg-card"/g)).toHaveLength(3)
    expect(home).toContain('<span class="card-desc">Package &lt;a&gt;.</span>')
    expect(read("assets/nav-a.js")).toBe(
      'window.DOCS_NAV = {"n":"a","p":"packages/a","d":[],"f":[{"n":"foo.ts","h":"packages/a/foo.ts.html"}]}\n',
    )
    expect(read("assets/packages.js")).toContain(
      '{"k":"a","n":"@kit/a","h":"packages/a/index.html"}',
    )
    const report = read("report.html")
    expect(report).toContain("<code>gone</code>")
    expect(report).toContain('<h2 id="findings">Other findings</h2>')
    expect(report).toContain("<td><code>packages/a</code>")
    expect(report).not.toContain("<td><code>apps/web</code>")
    const search = read("assets/search.js")
    expect(search).toContain(
      '["KitFoo.run","packages/a/foo.ts.html#KitFoo.run","symbol","foo.ts","@kit/a"]',
    )
    expect(search).not.toContain("guide")
  })
})

describe("SiteBuild.build as one tree", () => {
  it("writes every root and guide, one nav script and four-column search rows", async () => {
    const result = await SiteBuild.build({ root, config: oneTree, now })
    expect(result.totals).toEqual({
      pages: 6,
      sources: 5,
      documented: 4,
      undocumented: 1,
      stale: 1,
      findings: result.findings.length,
      missing: 2,
      builtAt: "2026-01-02T03:04:05Z",
    })
    for (const file of [
      "index.html",
      "packages/index.html",
      "packages/a/index.html",
      "apps/web/app/page.tsx.html",
      "docs/guide.md.html",
      "assets/nav.js",
      "assets/search.js",
    ]) {
      expect(has(file), file).toBe(true)
    }
    expect(has("assets/packages.js")).toBe(false)
    expect(has("assets/nav-a.js")).toBe(false)
    const foo = read("packages/a/foo.ts.html")
    expect(foo).not.toContain("data-package")
    expect(foo).toContain('<script src="../../assets/nav.js"></script>')
    expect(foo).toContain('<a href="../../index.html">root</a>')
    expect(foo).toContain('<code class="gone" title="No longer in the repository">apps/frontend')
    const guide = read("docs/guide.md.html")
    expect(guide).toContain('<span class="chip chip-violet">guide</span>')
    expect(guide).toContain('<a href="../packages/a/foo.ts.html" class="ref">')
    expect(guide).toContain("<code>public/logo.svg</code>")
    expect(read("apps/web/app/page.tsx.html")).toContain("<title>/ · page.tsx · web docs</title>")
    expect(read("index.html")).toContain("<h1>web docs</h1>")
    expect(read("report.html")).toContain('<th class="num">Required, missing</th>')
    const search = read("assets/search.js")
    expect(search).toContain(
      '["KitFoo","packages/a/foo.ts.html#KitFoo","symbol","packages/a/foo.ts"]',
    )
    expect(search).toContain('["guide.md","docs/guide.md.html","guide","docs/guide.md"]')
  })

  it("replaces its own previous output but never a foreign folder", async () => {
    await SiteBuild.build({ root, config: oneTree })
    writeFileSync(join(root, "docs-site", "leftover.html"), "old")
    await SiteBuild.build({ root, config: oneTree })
    expect(has("leftover.html")).toBe(false)
    await expect(SiteBuild.build({ root, config: oneTree, out: "packages" })).rejects.toThrow(
      /not created by the docs build/,
    )
    expect(existsSync(join(root, "packages/a/foo.ts"))).toBe(true)
  })
})
