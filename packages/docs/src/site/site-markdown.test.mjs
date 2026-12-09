import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { SiteLinks } from "./site-links.mjs"
import { SiteMarkdown } from "./site-markdown.mjs"

const OPTIONS = {
  roots: ["packages", "apps", "scripts", "tests", "docs"],
  extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
}
const tree = {
  files: new Set([
    "packages/a/foo.ts",
    "packages/a/foo.md",
    "packages/b/bar.ts",
    "packages/b/bar.md",
  ]),
  pages: [
    {
      page: "packages/a/foo.ts.html",
      doc: "packages/a/foo.md",
      source: "packages/a/foo.ts",
      dir: "packages/a",
    },
    {
      page: "packages/b/bar.ts.html",
      doc: "packages/b/bar.md",
      source: "packages/b/bar.ts",
      dir: "packages/b",
    },
  ],
}
const symbols = SiteLinks.symbols([
  { page: "packages/a/foo.ts.html", dir: "packages/a", names: ["KitFoo"] },
  { page: "packages/b/bar.ts.html", dir: "packages/b", names: ["KitBar"] },
])
let highlighter

beforeAll(async () => {
  highlighter = await SiteMarkdown.highlighter()
})

afterAll(() => highlighter.dispose())

const render = (markdown) => {
  const ctx = SiteMarkdown.context(tree.pages[0], {
    index: SiteLinks.index(tree, OPTIONS),
    symbols,
    highlighter,
  })
  return { html: SiteMarkdown.render(markdown, ctx), ctx }
}

describe("SiteMarkdown text helpers", () => {
  it("reads the layer parenthetical", () => {
    expect(SiteMarkdown.layer("# x\n\nLayer: `packages/a` (shared, pure). Text")).toBe(
      "shared, pure",
    )
    expect(SiteMarkdown.layer("Layer: ESLint plugin `docs` (tooling, Node only).")).toBe(
      "tooling, Node only",
    )
    expect(SiteMarkdown.layer("Layer: `packages/a`\n(client,\n  memoised). Text")).toBe(
      "client, memoised",
    )
    expect(SiteMarkdown.layer("# x\n\nNo layer here")).toBeNull()
    expect(SiteMarkdown.layer("Layer: none\n\nLater (paren)")).toBeNull()
  })

  it("summarises the first paragraph without the layer prefix or markup", () => {
    const markdown =
      "# x.ts\n\nLayer: `packages/a` (shared,\npure). The **export** [config](./y.md) of `x`.\n\n## `X`"
    expect(SiteMarkdown.summary(markdown)).toBe("The export config of x.")
    expect(SiteMarkdown.summary("# x\n\n```ts\ncode\n```\n\nAfter code.")).toBe("After code.")
    expect(SiteMarkdown.summary(`# x\n\n${"a".repeat(300)}`, 10)).toBe("aaaaaaaaa…")
    expect(SiteMarkdown.summary("# only")).toBe("")
  })

  it("slugs headings", () => {
    expect(SiteMarkdown.slug("Used by / Tests!")).toBe("used-by-tests")
    expect(SiteMarkdown.slug("!!!")).toBe("section")
  })
})

describe("SiteMarkdown.render", () => {
  it("gives symbol headings the symbol id and others a unique slug", () => {
    const { html, ctx } = render(
      "# foo.ts\n\n## `KitFoo` (default export)\n\n## Tests\n\n## Tests\n",
    )
    expect(html).toContain(
      '<section class="sec sec-symbol"><h2 id="KitFoo"><code>KitFoo</code> (default export)<a href="#KitFoo" aria-label="Link to KitFoo (default export)" class="anchor">#</a></h2>',
    )
    expect(html).toContain('<section class="sec sec-tests"><h2 id="tests">Tests<a href="#tests"')
    expect(html).toContain(
      '<section class="sec sec-tests-2"><h2 id="tests-2">Tests<a href="#tests-2"',
    )
    expect(html).toContain('<h1 id="foo-ts">foo.ts</h1>')
    expect(ctx.headings.map((h) => [h.depth, h.id, h.symbol])).toEqual([
      [1, "foo-ts", false],
      [2, "KitFoo", true],
      [2, "tests", false],
      [2, "tests-2", false],
    ])
  })

  it("groups everything after each level-two heading into its section", () => {
    const { html } = render(
      "# t\n\nLead.\n\n## `A`\n\nOne.\n\n### Sub\n\nTwo.\n\n## Security\n\nThree.\n",
    )
    expect(html.indexOf("<p>Lead.</p>")).toBeLessThan(html.indexOf("<section"))
    const sections = html.split("<section").slice(1)
    expect(sections).toHaveLength(2)
    expect(sections[0]).toContain("One.")
    expect(sections[0]).toContain("Two.")
    expect(sections[0]).not.toContain("Three.")
    expect(sections[1]).toMatch(/^ class="sec sec-security"/)
  })

  it("links symbols, repo paths, sibling files and relative markdown links", () => {
    const { html } = render(
      "Uses `KitBar.run()`, `packages/b/bar.ts:10-20`, `packages/b`, `foo.md` and [the doc](../b/bar.md#KitBar). `unknownName`.",
    )
    expect(html).toContain(
      '<a href="../b/bar.ts.html#KitBar" class="sym"><code>KitBar.run()</code></a>',
    )
    expect(html).toContain(
      '<a href="../b/bar.ts.html" class="ref"><code>packages/b/bar.ts:10-20</code></a>',
    )
    expect(html).toContain('<a href="../b/index.html" class="ref"><code>packages/b</code></a>')
    expect(html).toContain('<a href="foo.ts.html" class="ref"><code>foo.md</code></a>')
    expect(html).toContain('<a href="../b/bar.ts.html#KitBar">the doc</a>')
    expect(html).toContain("<code>unknownName</code>")
  })

  it("marks and records paths that are no longer in the repository", () => {
    const { html, ctx } = render("Port of `packages/legacy/old.ts:1-9`.")
    expect(html).toContain(
      '<code class="gone" title="No longer in the repository">packages/legacy/old.ts:1-9</code>',
    )
    expect(ctx.missing).toEqual(["packages/legacy/old.ts"])
  })

  it("drops raw HTML and neutralises script URLs", () => {
    const { html } = render(
      'Text <img src=x onerror="alert(1)"> and [x](javascript:alert(1)).\n\n<script>alert(2)</script>\n',
    )
    expect(html).not.toContain("<img")
    expect(html).not.toContain("<script")
    expect(html).not.toContain("javascript:")
  })

  it("highlights fenced code and falls back to plain text for unknown languages", () => {
    const { html } = render(
      "```ts\nconst a: Readonly<Record<string, number>> = {}\n```\n\n```klingon\nqapla'\n```\n",
    )
    expect(html).toContain('class="shiki shiki-themes github-light github-dark"')
    expect(html).toContain(
      '<div class="codeblock"><div class="code-head"><span class="code-lang">ts</span><button type="button" class="copy" aria-label="Copy code">Copy</button></div><pre',
    )
    expect(html).toContain('<span class="code-lang">klingon</span>')
    expect(html).toContain("Readonly")
    expect(html).toContain("&lt;")
    expect(html).toContain("qapla")
  })
})
