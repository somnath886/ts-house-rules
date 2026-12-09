import { describe, expect, it } from "vitest"
import { SiteClient } from "./site-client.mjs"
import { SiteConfig } from "./site-config.mjs"
import { SiteHtml } from "./site-html.mjs"
import { SiteTree } from "./site-tree.mjs"

const site = {
  ...SiteConfig.normalize({ packages: ["lib/*"], checkCommand: "pnpm docs:check" }),
  name: "Sample Kit",
}
const flat = { ...SiteConfig.normalize({ requiredDirs: ["lib/a"] }), name: "app" }
const entry = {
  page: "lib/a/foo.ts.html",
  doc: "lib/a/foo.md",
  source: "lib/a/foo.ts",
  title: "foo.ts",
  dir: "lib/a",
  guide: false,
}
const pkg = { key: "a", dir: "lib/a", name: "@kit/a", description: "Things <a>." }
const readme = {
  page: "lib/README.md.html",
  doc: "lib/README.md",
  source: null,
  title: "README.md",
  dir: "lib",
  guide: false,
}

describe("SiteHtml", () => {
  it("escapes HTML-significant characters", () => {
    expect(SiteHtml.escape(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    )
    expect(SiteHtml.escape(null)).toBe("")
  })

  it("wraps a page in the shell with root-relative assets", () => {
    const html = SiteHtml.shell(site, { page: "lib/a/foo.ts.html", title: "<x>", body: "<p>b</p>" })
    expect(html).toContain('data-root="../../"')
    expect(html).toContain('data-page="lib/a/foo.ts.html"')
    expect(html).toContain("<title>&lt;x&gt; · Sample Kit docs</title>")
    expect(html).toContain('href="../../assets/docs.css"')
    expect(html).toContain('src="../../assets/docs.js"')
    expect(html).toContain('<main id="main"><p>b</p></main>')
    expect(html).toContain(`<script>${SiteClient.boot()}</script>`)
    expect(html.indexOf(SiteClient.boot())).toBeLessThan(html.indexOf("docs.css"))
    for (const id of ["menu", "search", "results", "theme", "nav", "backdrop"]) {
      expect(html).toContain(`id="${id}"`)
    }
    expect(html).toContain('<script src="../../assets/packages.js"></script>')
    expect(html).not.toContain("data-package")
    expect(html).not.toContain("assets/nav")
    const scoped = SiteHtml.shell(site, { page: "lib/a/foo.ts.html", title: "x", body: "", pkg })
    expect(scoped).toContain('data-package="a"')
    expect(scoped).toContain('<script src="../../assets/nav-a.js"></script>')
    expect(scoped).toContain('aria-label="Package files"')
  })

  it("draws icons from the fixed set", () => {
    expect(SiteHtml.icon("search")).toMatch(
      /^<svg class="icon" viewBox="0 0 24 24"[^>]*aria-hidden="true">/,
    )
    expect(SiteHtml.icon("sun", "icon sun")).toContain('class="icon sun"')
  })

  it("colours short layer words by role and keeps long phrases neutral", () => {
    expect(SiteHtml.tone(site, "server")).toBe("amber")
    expect(SiteHtml.tone(site, "client runtime")).toBe("blue")
    expect(SiteHtml.tone(site, "pure")).toBe("green")
    expect(SiteHtml.tone(site, "print")).toBe("violet")
    expect(SiteHtml.tone(site, "tooling")).toBe("slate")
    expect(SiteHtml.tone(site, "memoised")).toBe("neutral")
    expect(SiteHtml.tone(site, "no runtime docx import")).toBe("neutral")
    expect(SiteHtml.chips(site, "shared, pure; no runtime `docx` import")).toEqual([
      '<span class="chip chip-green">shared</span>',
      '<span class="chip chip-green">pure</span>',
      '<span class="chip chip-neutral">no runtime docx import</span>',
    ])
    expect(SiteHtml.chips(site, "a, b, c, d, e", 2)).toHaveLength(2)
    expect(SiteHtml.chips(site, null)).toEqual([])
    expect(SiteHtml.chip("<x>", "blue")).toBe('<span class="chip chip-blue">&lt;x&gt;</span>')
  })

  it("builds breadcrumbs from Packages, through the package, to the folder", () => {
    const crumbs = SiteHtml.crumbs(site, "lib/a/foo.ts.html", "lib/a")
    expect(crumbs).toContain('<a href="../../index.html">Packages</a>')
    expect(crumbs).toContain('<a href="../index.html">lib</a>')
    expect(crumbs).toContain('<a href="index.html">a</a>')
    const scoped = SiteHtml.crumbs(site, "lib/a/b/c/x.ts.html", "lib/a/b/c", pkg)
    expect(scoped).toBe(
      '<nav class="crumbs" aria-label="Breadcrumbs"><a href="../../../../index.html">Packages</a><span class="sep" aria-hidden="true">/</span><a href="../../index.html">@kit/a</a><span class="sep" aria-hidden="true">/</span><a href="../index.html">b</a><span class="sep" aria-hidden="true">/</span><a href="index.html">c</a></nav>',
    )
    expect(SiteHtml.crumbs(site, "lib/x.ts.html", "lib", pkg)).toContain(
      '<a href="index.html">lib</a>',
    )
  })

  it("lists level two and three headings in the table of contents", () => {
    const toc = SiteHtml.toc([
      { depth: 1, text: "foo.ts", id: "foo-ts", symbol: false },
      { depth: 2, text: "KitFoo", id: "KitFoo", symbol: true },
      { depth: 3, text: "Notes", id: "notes", symbol: false },
    ])
    expect(toc).toContain('<li class="d2 sym"><a href="#KitFoo">KitFoo</a></li>')
    expect(toc).toContain('<li class="d3"><a href="#notes">Notes</a></li>')
    expect(toc).not.toContain("foo-ts")
    expect(SiteHtml.toc([])).toBe("")
  })

  it("renders a doc page with its source link, layer badge and stale warning", () => {
    const html = SiteHtml.docPage(site, {
      entry,
      layer: "shared, pure",
      sourceHref: "vscode://file/repo/lib/a/foo.ts",
      body: "<h1>foo.ts</h1>",
      headings: [],
      stale: ["Gone"],
    })
    expect(html).toContain('<a class="source-btn" href="vscode://file/repo/lib/a/foo.ts"')
    expect(html).toContain("<span>lib/a/foo.ts</span></a>")
    expect(html).toContain(
      '<h1>foo.ts</h1><div class="meta"><span class="chip chip-green">shared</span><span class="chip chip-green">pure</span>',
    )
    expect(html).toContain("<strong>Stale headings</strong><p><code>Gone</code> is not exported")
    const loose = SiteHtml.docPage(site, {
      entry: readme,
      layer: null,
      sourceHref: null,
      body: "",
      headings: [],
      stale: [],
    })
    expect(loose).toContain("<span>lib/README.md</span></span>")
    expect(loose).toContain('<article class="doc"><div class="meta">')
    expect(loose).toContain("no source file")
    expect(loose).not.toContain("Stale headings")
  })

  it("renders directory pages, the home page and the report", () => {
    const dirs = SiteTree.directories([entry, readme])
    const info = new Map([[entry.page, { layer: "shared", summary: "Does <things>." }]])
    const dir = SiteHtml.dirPage(site, dirs.get("lib/a"), dirs, info)
    expect(dir).toContain("<h1>lib/a/</h1>")
    expect(dir).toContain('<p class="lead">1 page</p>')
    expect(dir).toContain('<a class="row" href="foo.ts.html">')
    expect(dir).toContain('<span class="row-title">foo.ts</span>')
    expect(dir).toContain('<span class="row-sub">Does &lt;things&gt;.</span>')
    expect(dir).toContain('<span class="chip chip-green">shared</span>')
    const home = SiteHtml.packagesHome(
      site,
      {
        pages: 2,
        documented: 3,
        sources: 4,
        stale: 1,
        missing: 5,
        builtAt: "2026-01-01T00:00:00Z",
      },
      [
        { ...pkg, sources: 4, documented: 3 },
        { key: "t", dir: "lib/t", name: "@kit/t", description: "", sources: 0, documented: 0 },
      ],
    )
    expect(home).toContain("<h1>Sample Kit</h1>")
    expect(home).toContain("2 packages · 2 pages · 75% documented · 1 stale heading")
    expect(home).toContain('<a href="report.html">Report</a>')
    expect(home).toContain(
      '<a class="card pkg-card" href="lib/a/index.html"><span class="card-icon">',
    )
    expect(home).toContain(
      '<span class="card-title">@kit/a</span><span class="card-desc">Things &lt;a&gt;.</span><span class="card-meta">4 source files · 3 documented (75%)</span>',
    )
    expect(home).toContain(
      '<span class="card-title">@kit/t</span><span class="card-meta">No source files</span>',
    )
    expect(home).not.toContain('class="stats"')
    expect(SiteHtml.coverageLine({ sources: 1, documented: 1 })).toBe(
      "1 source file · 1 documented (100%)",
    )
    const scoped = SiteHtml.dirPage(site, dirs.get("lib/a"), dirs, info, { ...pkg, dir: "lib" })
    expect(scoped).toContain('data-package="a"')
    expect(scoped).toContain(
      '<a href="../../index.html">Packages</a><span class="sep" aria-hidden="true">/</span><a href="../index.html">@kit/a</a></nav>',
    )
    const card = { ...pkg, dir: "lib", key: "lib", sources: 2, documented: 1 }
    const page = SiteHtml.packagePage(site, card, dirs, info)
    expect(page).toContain('data-package="lib"')
    expect(page).toContain('<div class="eyebrow">Package</div><h1>@kit/a</h1>')
    expect(page).toContain('<p class="lead">Things &lt;a&gt;.</p>')
    expect(page).toContain("2 source files · 1 documented (50%)")
    expect(page).toContain('<a class="card" href="a/index.html">')
    expect(page).toContain('<a class="row" href="README.md.html">')
    const deep = SiteTree.directories([entry])
    const only = SiteHtml.packagePage(site, { ...card, sources: 1, documented: 1 }, deep, info)
    expect(only).toContain("showing <code>a/</code>")
    expect(only).toContain('<a class="row" href="a/foo.ts.html">')
    const empty = SiteHtml.packagePage(
      site,
      { key: "t", dir: "lib/t", name: "@kit/t", description: "", sources: 0, documented: 0 },
      dirs,
      info,
      ["lib/t/package.json", "lib/t/src/tokens.css"],
    )
    expect(empty).toContain("<p>No documented source files.</p>")
    expect(empty).toContain('<span class="row-title">src/tokens.css</span>')
    expect(empty).not.toContain("lead")
    const report = SiteHtml.report(site, {
      coverage: [{ area: "lib/a", sources: 2, documented: 1 }],
      findings: [
        { rule: "nodoc", doc: "lib/a/bar.md", name: "bar.ts", message: "no doc" },
        { rule: "stale", doc: entry.doc, name: "Gone", message: "gone" },
        { rule: "stale", doc: "lib/z/off-site.md", name: "Old", message: "gone" },
        { rule: "parse", doc: entry.doc, name: "foo.ts", message: "bad <syntax>" },
        { rule: "orphan", doc: "lib/a/notes.md", name: "notes.md", message: "no <source>" },
        { rule: "params", doc: entry.doc, name: "run", message: "`a` not described" },
      ],
      pages: new Map([[entry.doc, entry]]),
      missing: new Map([["packages/legacy/old.ts", new Set([entry])]]),
    })
    expect(report).toContain("<td><code>lib/a</code></td>")
    expect(report).toContain('<span style="width: 50%"></span></div><span class="pct">50%</span>')
    expect(report).toContain('<span class="stat-value">50%</span>')
    expect(report).toContain('<a class="row" href="lib/a/foo.ts.html">')
    expect(report).toContain('<span class="row-sub"><code>Gone</code></span>')
    expect(report).toContain("bad &lt;syntax&gt;")
    expect(report).toContain("<code>lib/a/bar.ts</code>")
    expect(report).toContain('<code class="gone">packages/legacy/old.ts</code> cited by')
    expect(report).toContain('<span class="row"><svg')
    expect(report).toContain('<span class="row-title">lib/z/off-site.md</span>')
    expect(report).toContain('<h2 id="findings">Other findings</h2>')
    expect(report).toContain('<summary>orphan<span class="count">1</span></summary>')
    expect(report).toContain("<code>lib/a/notes.md</code> <code>notes.md</code>: no &lt;source&gt;")
    expect(report).toContain(
      '<a href="lib/a/foo.ts.html">lib/a/foo.ts</a> <code>run</code>: `a` not described',
    )
    const clean = SiteHtml.report(site, {
      coverage: [],
      findings: [],
      pages: new Map(),
      missing: new Map(),
    })
    expect(clean).toContain("None.")
    expect(clean).not.toContain("Other findings")
  })

  it("serialises the nav tree and the search index", () => {
    const dirs = SiteTree.directories([entry, readme])
    expect(SiteHtml.navData(dirs)).toEqual({
      n: "",
      p: "",
      d: [
        {
          n: "lib",
          p: "lib",
          d: [{ n: "a", p: "lib/a", d: [], f: [{ n: "foo.ts", h: "lib/a/foo.ts.html" }] }],
          f: [{ n: "README.md", h: "lib/README.md.html" }],
        },
      ],
      f: [],
    })
    expect(SiteHtml.navData(dirs, "lib/a")).toEqual({
      n: "a",
      p: "lib/a",
      d: [],
      f: [{ n: "foo.ts", h: "lib/a/foo.ts.html" }],
    })
    expect(SiteHtml.navData(dirs, "lib/none")).toEqual({ n: "none", p: "lib/none", d: [], f: [] })
    expect(SiteHtml.packagesData([pkg])).toEqual([{ k: "a", n: "@kit/a", h: "lib/a/index.html" }])
    const symbols = new Map([["KitFoo", [{ page: entry.page, dir: entry.dir, id: "KitFoo" }]]])
    expect(SiteHtml.searchData([entry, readme], symbols)).toEqual([
      ["foo.ts", "lib/a/foo.ts.html", "file", "lib/a/foo.ts"],
      ["README.md", "lib/README.md.html", "file", "lib/README.md"],
      ["KitFoo", "lib/a/foo.ts.html#KitFoo", "symbol", "lib/a/foo.ts"],
    ])
    expect(SiteHtml.searchData([entry, readme], symbols, [pkg])).toEqual([
      ["foo.ts", "lib/a/foo.ts.html", "file", "foo.ts", "@kit/a"],
      ["README.md", "lib/README.md.html", "file", "lib/README.md", ""],
      ["KitFoo", "lib/a/foo.ts.html#KitFoo", "symbol", "foo.ts", "@kit/a"],
    ])
    expect(SiteHtml.dataScript("X", { a: "</script>" })).toBe('window.X = {"a":"</script>"}\n')
  })
})

describe("SiteHtml in the tree layout", () => {
  const dirs = SiteTree.directories([entry, readme])
  const info = new Map()

  it("loads one nav script, starts the breadcrumbs at root and names the site", () => {
    const html = SiteHtml.shell(flat, { page: "lib/a/foo.ts.html", title: "x", body: "" })
    expect(html).toContain('<script src="../../assets/nav.js"></script>')
    expect(html).not.toContain("packages.js")
    expect(html).toContain('<nav id="nav" aria-label="Files"></nav>')
    expect(html).toContain("<title>x · app docs</title>")
    expect(SiteHtml.crumbs(flat, "lib/a/foo.ts.html", "lib/a")).toContain(
      '<a href="../../index.html">root</a>',
    )
    expect(SiteHtml.byPackage(flat)).toBe(false)
    expect(SiteHtml.byPackage(site)).toBe(true)
  })

  it("renders a home with stat tiles and the root listing", () => {
    const totals = { pages: 2, sources: 1, documented: 1, stale: 0, missing: 3, builtAt: "now" }
    const html = SiteHtml.treeHome(flat, totals, dirs, info)
    expect(html).toContain("<h1>app docs</h1>")
    expect(html.match(/class="stat"/g)).toHaveLength(4)
    expect(html).toContain('href="report.html#missing"')
    expect(html).toContain('<span class="card-title">lib</span>')
  })

  it("adds the required column and a custom coverage note to the report", () => {
    const rows = [{ area: "lib/a", sources: 2, documented: 1, requiredMissing: 1 }]
    const report = { coverage: rows, findings: [], pages: new Map(), missing: new Map() }
    const html = SiteHtml.report(flat, report)
    expect(html).toContain('<th class="num">Required, missing</th>')
    expect(html).toContain('<td class="num">1</td></tr>')
    expect(html).toContain("<code>house-docs check</code> fails on a missing doc.")
    expect(SiteHtml.report(site, report)).not.toContain("Required, missing")
    const noted = { ...flat, coverageNote: 'Only "core" (`a < b`) counts.' }
    expect(SiteHtml.coverageNote(noted)).toBe('Only "core" (<code>a &lt; b</code>) counts.')
    expect(SiteHtml.inline("a & `b`")).toBe("a &amp; <code>b</code>")
  })

  it("leaves the package column out of the search rows", () => {
    expect(SiteHtml.searchData([entry], new Map())).toEqual([
      ["foo.ts", "lib/a/foo.ts.html", "file", "lib/a/foo.ts"],
    ])
    expect(SiteHtml.scripts(site, "", null)).toBe('<script src="assets/packages.js"></script>\n')
    expect(SiteHtml.navLabel(site, null)).toBe("Packages")
    expect(SiteHtml.navLabel(site, { key: "a" })).toBe("Package files")
  })
})
