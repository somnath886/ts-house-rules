import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { SiteCli } from "./site-cli.mjs"

let root
let lines

const write = (file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}
const io = () => ({
  cwd: root,
  log: (line) => lines.push(line),
  error: (line) => lines.push(`error: ${line}`),
})

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "site-cli-"))
  lines = []
  write("packages/p/package.json", '{ "name": "@kit/p" }')
  write("packages/p/src/x.ts", "export const x = 1\nexport const y = 2\n")
  write("packages/p/src/x.md", "# x.ts\n\n## `x`\n\n## `old`\n")
  write("packages/p/src/lone.ts", "export const lone = 1\n")
  write("packages/p/src/notes.md", "# notes\n")
  write(
    "house.config.mjs",
    'export default { docs: { roots: ["packages"], site: { packages: ["packages/*"] } } }\n',
  )
  write("tree.config.mjs", 'export default { docs: { roots: ["packages"], format: "headings" } }\n')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("SiteCli.parse", () => {
  it("reads the options", () => {
    expect(SiteCli.parse([])).toEqual({ out: null, sourceBase: null, root: null, config: null })
    expect(
      SiteCli.parse(["--out", "x", "--source-base", "https://h/", "--root", "r", "--config", "c"]),
    ).toEqual({ out: "x", sourceBase: "https://h/", root: "r", config: "c" })
  })

  it("rejects unknown flags and missing values", () => {
    for (const argv of [["--watch"], ["--out"], ["--out", "--source-base"], ["serve"]]) {
      expect(() => SiteCli.parse(argv)).toThrow(SiteCli.USAGE)
    }
  })
})

describe("SiteCli.run", () => {
  it("prints the usage and exits 2 on bad arguments", async () => {
    expect(await SiteCli.run(["--nope"], io())).toBe(2)
    expect(lines).toEqual([`error: ${SiteCli.USAGE}`])
  })

  it("builds by package, prints the check's counts and the totals, and exits 0", async () => {
    expect(await SiteCli.run(["--out", "site"], io())).toBe(0)
    expect(existsSync(join(root, "site", "packages", "p", "src", "x.ts.html"))).toBe(true)
    expect(lines[0]).toMatch(
      /^docs: the check reports \d+ finding\(s\) before its baseline \(nodoc 1, orphan 1, stale 1, undoc 1, /,
    )
    expect(lines.slice(1)).toEqual([
      "docs: 1 packages, 2 pages, 1/2 sources documented, 1 stale heading(s), 0 removed path(s) cited",
      "docs: open site/index.html",
    ])
  })

  it("builds one tree from another config file, without the package count", async () => {
    expect(await SiteCli.run(["--config", "tree.config.mjs"], io())).toBe(0)
    expect(existsSync(join(root, "docs-site", "assets", "nav.js"))).toBe(true)
    expect(lines.at(-2)).toBe(
      "docs: 2 pages, 1/2 sources documented, 1 stale heading(s), 0 removed path(s) cited",
    )
    expect(lines.at(-1)).toBe("docs: open docs-site/index.html")
  })

  it("exits 1 with the reason when the output folder is refused or the config is wrong", async () => {
    expect(await SiteCli.run(["--out", "packages"], io())).toBe(1)
    expect(lines[0]).toMatch(/^error: Refusing to replace/)
    write("bad.config.mjs", "export default { docs: { site: { nope: 1 } } }\n")
    expect(await SiteCli.run(["--config", "bad.config.mjs"], io())).toBe(1)
    expect(lines[1]).toBe("error: bad.config.mjs: unknown key `docs.site.nope`")
  })

  it("counts the findings by rule and formats both totals lines", () => {
    const out = []
    SiteCli.findings([], (line) => out.push(line))
    SiteCli.findings(
      [
        { rule: "guard", doc: "app/page.md", name: "page.md", message: "x" },
        { rule: "nodoc", doc: "a.md", name: "a.ts", message: "x" },
        { rule: "guard", doc: "app/b/page.md", name: "page.md", message: "x" },
      ],
      (line) => out.push(line),
    )
    expect(out).toEqual([
      "docs: the check reports nothing",
      "docs: the check reports 3 finding(s) before its baseline (guard 2, nodoc 1); the report " +
        "page lists them and `house-docs check` decides",
    ])
    expect(SiteCli.summary({ pages: 1, documented: 1, sources: 1, stale: 0, missing: 0 })).toBe(
      "docs: 1 pages, 1/1 sources documented, 0 stale heading(s), 0 removed path(s) cited",
    )
    expect(
      SiteCli.summary({ packages: 2, pages: 1, documented: 1, sources: 1, stale: 0, missing: 0 }),
    ).toBe(
      "docs: 2 packages, 1 pages, 1/1 sources documented, 0 stale heading(s), 0 removed path(s) cited",
    )
  })
})
