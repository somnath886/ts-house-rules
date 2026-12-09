import { describe, expect, it } from "vitest"
import { SiteLinks } from "./site-links.mjs"

const OPTIONS = {
  roots: ["packages", "apps", "scripts", "tests", "docs"],
  extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
}
const tree = {
  files: new Set([
    "packages/a/foo.ts",
    "packages/a/foo.md",
    "packages/a/bar.ts",
    "packages/b/index.tsx",
    "packages/b/index.md",
    "packages/c/raw.json",
  ]),
  pages: [
    {
      page: "packages/a/foo.ts.html",
      doc: "packages/a/foo.md",
      source: "packages/a/foo.ts",
      dir: "packages/a",
    },
    {
      page: "packages/b/index.tsx.html",
      doc: "packages/b/index.md",
      source: "packages/b/index.tsx",
      dir: "packages/b",
    },
  ],
}
const index = SiteLinks.index(tree, OPTIONS)

describe("SiteLinks paths", () => {
  it("computes relative hrefs and the root prefix", () => {
    expect(SiteLinks.href("packages/a/foo.ts.html", "packages/b/index.tsx.html")).toBe(
      "../b/index.tsx.html",
    )
    expect(SiteLinks.href("packages/a/foo.ts.html", "packages/a/foo.ts.html", "X")).toBe(
      "foo.ts.html#X",
    )
    expect(SiteLinks.href("index.html", "packages/index.html")).toBe("packages/index.html")
    expect(SiteLinks.rootOf("packages/a/foo.ts.html")).toBe("../../")
    expect(SiteLinks.rootOf("index.html")).toBe("")
    expect(SiteLinks.dirPage("")).toBe("index.html")
    expect(SiteLinks.dirPage("packages/a")).toBe("packages/a/index.html")
  })

  it("recognises repo paths with line suffixes, hashes and trailing slashes", () => {
    expect(SiteLinks.pathRef("packages/a/foo.ts:12-30", index)).toEqual({
      path: "packages/a/foo.ts",
      hash: "",
    })
    expect(SiteLinks.pathRef("packages/a/foo.ts:63,85", index)).toEqual({
      path: "packages/a/foo.ts",
      hash: "",
    })
    expect(SiteLinks.pathRef("packages/a/foo.ts#Foo", index)).toEqual({
      path: "packages/a/foo.ts",
      hash: "Foo",
    })
    expect(SiteLinks.pathRef("packages/a/", index)).toEqual({ path: "packages/a", hash: "" })
    expect(SiteLinks.pathRef("packages", index)).toEqual({ path: "packages", hash: "" })
    expect(SiteLinks.pathRef("{packages,apps}/**/*.ts", index)).toBeNull()
    expect(SiteLinks.pathRef("packages/x.ts and more", index)).toBeNull()
    expect(SiteLinks.pathRef("packages-old/x.ts", index)).toBeNull()
    expect(SiteLinks.pathRef("KitFoo", index)).toBeNull()
  })

  it("resolves a path to a page, a directory, an undocumented file or nothing", () => {
    expect(SiteLinks.resolvePath("packages/a/foo.ts", index)).toEqual({
      kind: "page",
      page: "packages/a/foo.ts.html",
    })
    expect(SiteLinks.resolvePath("packages/a/foo", index)).toEqual({
      kind: "page",
      page: "packages/a/foo.ts.html",
    })
    expect(SiteLinks.resolvePath("packages/a/foo.md", index)).toEqual({
      kind: "page",
      page: "packages/a/foo.ts.html",
    })
    expect(SiteLinks.resolvePath("packages/b", index)).toEqual({
      kind: "page",
      page: "packages/b/index.tsx.html",
    })
    expect(SiteLinks.resolvePath("packages/a", index)).toEqual({
      kind: "dir",
      page: "packages/a/index.html",
    })
    expect(SiteLinks.resolvePath("packages/a/bar.ts", index)).toEqual({ kind: "file" })
    expect(SiteLinks.resolvePath("packages/c", index)).toEqual({ kind: "file" })
    expect(SiteLinks.resolvePath("packages/gone/old.ts", index)).toEqual({ kind: "missing" })
    const onDisk = SiteLinks.index(tree, { ...OPTIONS, exists: (path) => path === "docs/logo.svg" })
    expect(SiteLinks.resolvePath("docs/logo.svg", onDisk)).toEqual({ kind: "file" })
    expect(SiteLinks.resolvePath("docs/gone.svg", onDisk)).toEqual({ kind: "missing" })
  })

  it("leaves paths outside the scope alone, whether or not they exist", () => {
    const scoped = SiteLinks.index(tree, {
      ...OPTIONS,
      exists: (path) => path === "scripts/dev/x.mjs",
      scope: ["packages"],
    })
    expect(scoped.scope).toEqual(["packages"])
    expect(SiteLinks.resolvePath("scripts/dev/x.mjs", scoped)).toEqual({ kind: "outside" })
    expect(SiteLinks.resolvePath("apps/frontend/gone.ts", scoped)).toEqual({ kind: "outside" })
    expect(SiteLinks.resolvePath("packages-old/x.ts", scoped)).toEqual({ kind: "outside" })
    expect(SiteLinks.resolvePath("packages/a/foo.ts", scoped).kind).toBe("page")
    expect(SiteLinks.resolvePath("packages/gone/old.ts", scoped)).toEqual({ kind: "missing" })
    expect(index.scope).toBeNull()
  })

  it("resolves sibling file names and relative links against the page directory", () => {
    expect(SiteLinks.relativeRef("foo.md", "packages/a", index)).toEqual({
      kind: "page",
      page: "packages/a/foo.ts.html",
    })
    expect(SiteLinks.relativeRef("../b/index.tsx", "packages/a", index)).toEqual({
      kind: "page",
      page: "packages/b/index.tsx.html",
    })
    expect(SiteLinks.relativeRef("bar.ts", "packages/a", index)).toBeNull()
    expect(SiteLinks.relativeRef("../../../x.md", "packages/a", index)).toBeNull()
    expect(SiteLinks.relativeRef("not a file", "packages/a", index)).toBeNull()
  })
})

describe("SiteLinks symbols", () => {
  const symbols = SiteLinks.symbols([
    {
      page: "packages/a/foo.ts.html",
      dir: "packages/a",
      names: ["KitFoo", "KitFoo.run", "helper", "wallet(text, input)", "default", "a b"],
    },
    { page: "packages/a/baz.ts.html", dir: "packages/a", names: ["shared"] },
    { page: "packages/b/index.tsx.html", dir: "packages/b", names: ["KitBar", "helper", "shared"] },
  ])

  it("indexes heading names by id, skipping default and non-identifiers", () => {
    expect([...symbols.keys()].sort()).toEqual([
      "KitBar",
      "KitFoo",
      "KitFoo.run",
      "helper",
      "shared",
      "wallet",
    ])
    expect(symbols.get("helper")).toHaveLength(2)
    expect(SiteLinks.symbolId("wallet(text, input)")).toBe("wallet")
    expect(SiteLinks.symbolId("a b")).toBe("a-b")
  })

  it("prefers the current page, then a unique match in the directory, then a unique PascalCase name", () => {
    const fromFoo = { page: "packages/a/foo.ts.html", dir: "packages/a" }
    const fromBar = { page: "packages/b/index.tsx.html", dir: "packages/b" }
    const elsewhere = { page: "packages/z/z.ts.html", dir: "packages/z" }
    expect(SiteLinks.resolveSymbol("helper", fromFoo, symbols).page).toBe("packages/a/foo.ts.html")
    expect(SiteLinks.resolveSymbol("helper", fromBar, symbols).page).toBe(
      "packages/b/index.tsx.html",
    )
    expect(SiteLinks.resolveSymbol("helper", elsewhere, symbols)).toBeNull()
    expect(
      SiteLinks.resolveSymbol(
        "shared",
        { page: "packages/a/other.html", dir: "packages/a" },
        symbols,
      ).page,
    ).toBe("packages/a/baz.ts.html")
    expect(SiteLinks.resolveSymbol("KitBar", elsewhere, symbols)).toEqual({
      page: "packages/b/index.tsx.html",
      dir: "packages/b",
      id: "KitBar",
    })
    expect(SiteLinks.resolveSymbol("KitFoo.run()", elsewhere, symbols).id).toBe("KitFoo.run")
    expect(SiteLinks.resolveSymbol("KitFoo.missing(x, y)", elsewhere, symbols).id).toBe("KitFoo")
    expect(SiteLinks.resolveSymbol("KitNone", elsewhere, symbols)).toBeNull()
    expect(SiteLinks.resolveSymbol("{ a, b }", elsewhere, symbols)).toBeNull()
  })
})
