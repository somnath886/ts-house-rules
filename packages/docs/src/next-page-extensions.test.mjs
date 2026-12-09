import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsConfig } from "./docs-config.mjs"
import { DocsRoutes } from "./docs-routes.mjs"
import { NextPageExtensions } from "./next-page-extensions.mjs"

const routes = DocsRoutes.normalize({ under: ["app"] })
const FILES = ["app/page.md", "app/a/route.mdx", "app/a/notes.md", "lib/page.md", "app/page.tsx"]

let root

const write = (file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "next-page-extensions-"))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("NextPageExtensions", () => {
  it("is off unless the config turns it on", () => {
    expect(NextPageExtensions.normalize(undefined)).toEqual({ pageExtensions: false })
    expect(NextPageExtensions.normalize({ pageExtensions: true })).toEqual({ pageExtensions: true })
    expect(DocsConfig.from({}).next).toEqual({ pageExtensions: false })
    expect(() => NextPageExtensions.normalize({ pages: true })).toThrow(
      "unknown key `docs.next.pages`",
    )
    expect(() => NextPageExtensions.normalize({ pageExtensions: "md" })).toThrow(/true or false/)
    expect(() => NextPageExtensions.normalize([])).toThrow("`docs.next` must be an object")
  })

  it("reads the Markdown extensions out of a literal pageExtensions list", () => {
    const read = NextPageExtensions.markdownExtensions
    expect(read('export default { pageExtensions: ["ts", "tsx", "md", "mdx"] }')).toEqual([
      "md",
      "mdx",
    ])
    expect(read("const c = { pageExtensions : [ 'mdx' ] }")).toEqual(["mdx"])
    expect(read('export default { pageExtensions: ["ts", "tsx"] }')).toEqual([])
    expect(read("export default {}")).toEqual([])
  })

  it("lists the docs named like a route file under a route folder", () => {
    expect(NextPageExtensions.specialDocs(FILES, routes)).toEqual([
      "app/a/route.mdx",
      "app/page.md",
    ])
    expect(NextPageExtensions.specialDocs(FILES, DocsRoutes.normalize({}))).toEqual([])
  })

  it("reports each such doc when next.config serves Markdown, and nothing for a plain list", () => {
    write("next.config.mjs", 'export default { pageExtensions: ["tsx"] }\n')
    expect(NextPageExtensions.problems(root, FILES, routes)).toEqual([])
    rmSync(join(root, "next.config.mjs"))
    write("next.config.ts", 'export default { pageExtensions: ["tsx", "md"] }\n')
    expect(NextPageExtensions.problems(root, FILES, routes)).toEqual([
      {
        rule: "guard",
        doc: "app/a/route.mdx",
        name: "route.mdx",
        message: "would be served as a route: next.config pageExtensions includes md",
      },
      {
        rule: "guard",
        doc: "app/page.md",
        name: "page.md",
        message: "would be served as a route: next.config pageExtensions includes md",
      },
    ])
  })

  it("never passes without guarding: no next.config, or a list it cannot read, is a finding", () => {
    const [missing] = NextPageExtensions.problems(root, FILES, routes)
    expect(missing).toMatchObject({ rule: "guard", doc: "next.config", name: "pageExtensions" })
    expect(missing.message).toMatch(/is on, but the root has no next.config.ts/)
    write("next.config.ts", "const exts = ['tsx', 'md']\nexport default { pageExtensions: exts }\n")
    const [unreadable] = NextPageExtensions.problems(root, FILES, routes)
    expect(unreadable).toMatchObject({ rule: "guard", doc: "next.config.ts" })
    expect(unreadable.message).toMatch(/not a literal array/)
    write("next.config.ts", "export default { reactStrictMode: true }\n")
    expect(NextPageExtensions.read(root)).toEqual({
      file: "next.config.ts",
      state: "default",
      extensions: [],
    })
    expect(NextPageExtensions.problems(root, FILES, routes)).toEqual([])
  })

  it("needs route folders when it is on", () => {
    expect(() => DocsConfig.from({ docs: { next: { pageExtensions: true } } }, "x.mjs")).toThrow(
      "x.mjs: `docs.next.pageExtensions` needs `docs.routes.under`",
    )
    expect(
      DocsConfig.from({ docs: { next: { pageExtensions: true }, routes: { under: ["app"] } } })
        .next,
    ).toEqual({ pageExtensions: true })
  })

  it("says whether it is on, off or cannot run", () => {
    const on = { pageExtensions: true }
    const off = { pageExtensions: false }
    expect(NextPageExtensions.status(root, off)).toBeNull()
    expect(NextPageExtensions.status(root, on)).toBe(
      "next guard: on, but no next.config file at the root",
    )
    write("next.config.ts", "export default {}\n")
    expect(NextPageExtensions.status(root, off)).toBe(
      "next guard: off (next.config.ts found; set docs.next.pageExtensions to turn it on)",
    )
    expect(NextPageExtensions.status(root, on)).toBe(
      "next guard: on (next.config.ts serves no Markdown)",
    )
    write("next.config.ts", 'export default { pageExtensions: ["tsx", "mdx"] }\n')
    expect(NextPageExtensions.status(root, on)).toBe("next guard: on (next.config.ts serves mdx)")
    write("next.config.ts", "export default { pageExtensions: list }\n")
    expect(NextPageExtensions.status(root, on)).toBe(
      "next guard: on, but next.config.ts pageExtensions is unreadable",
    )
  })

  it("is run by the check only when docs.next.pageExtensions is set", () => {
    write("next.config.ts", 'export default { pageExtensions: ["tsx", "md"] }\n')
    write("app/page.tsx", "export default function Page() {}\n")
    write("app/page.md", "# page.tsx\n\n## `Page`\n")
    const docs = { roots: ["app"], format: "headings", routes: { under: ["app"] } }
    const off = DocsFindings.run(root, DocsConfig.from({ docs }))
    expect(off).toEqual([])
    const on = DocsFindings.run(
      root,
      DocsConfig.from({ docs: { ...docs, next: { pageExtensions: true } } }),
    )
    expect(on.map((finding) => `${finding.rule} ${finding.doc}`)).toEqual(["guard app/page.md"])
  })
})
