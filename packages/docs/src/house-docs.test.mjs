import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsCli } from "./cli.mjs"
import { HouseDocs } from "./house-docs.mjs"

let root
let lines

const write = (file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}
const io = (extra = {}) => ({
  cwd: root,
  log: (line) => lines.push(line),
  error: (line) => lines.push(`error: ${line}`),
  ...extra,
})

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "house-docs-"))
  lines = []
  write("house.config.mjs", 'export default { docs: { roots: ["src"], format: "headings" } }\n')
  write("src/a.ts", "export const a = 1\n")
  write("src/a.md", "# a.ts\n\n## `a`\n")
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("HouseDocs.run", () => {
  it("runs the check under `check`, with the same flags and output as DocsCli", async () => {
    expect(await HouseDocs.run(["check"], io())).toBe(0)
    const viaSubcommand = lines
    lines = []
    expect(await DocsCli.run([], io())).toBe(0)
    expect(viaSubcommand).toEqual(lines)
    expect(lines.at(-1)).toBe("house-docs: ok")
    write("src/b.ts", "export const b = 1\n")
    lines = []
    expect(await HouseDocs.run(["check", "--root", "."], io())).toBe(1)
    expect(lines[0]).toBe("nodoc src/b.md b.ts: the source has no sibling doc")
  })

  it("builds the site under `build`", async () => {
    expect(await HouseDocs.run(["build", "--out", "site"], io())).toBe(0)
    expect(lines.at(-1)).toBe("docs: open site/index.html")
  })

  it("reports a site that fails to load as an error, exit 1", async () => {
    const loadSite = async () => {
      throw new Error("Cannot find package 'shiki'")
    }
    expect(await HouseDocs.run(["build"], io({ loadSite }))).toBe(1)
    expect(lines).toEqual(["error: Cannot find package 'shiki'"])
    expect((await HouseDocs.site()).SiteCli.NAME).toBe("house-docs")
  })

  it("is the package's one bin, and the site's renderers are regular dependencies", () => {
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))
    expect(manifest.bin).toEqual({ "house-docs": "./src/house-docs.mjs" })
    expect(Object.keys(manifest.dependencies).sort()).toEqual([
      "react",
      "react-dom",
      "react-markdown",
      "remark-gfm",
      "shiki",
    ])
    expect(manifest.peerDependenciesMeta).toBeUndefined()
    expect(Object.keys(manifest.peerDependencies).sort()).toEqual([
      "typescript",
      "typescript-eslint",
    ])
  })

  it("prints the usage for --help, and exits 2 on anything else", async () => {
    expect(await HouseDocs.run(["--help"], io())).toBe(0)
    expect(lines).toEqual([HouseDocs.USAGE])
    lines = []
    expect(await HouseDocs.run([], io())).toBe(2)
    expect(await HouseDocs.run(["serve"], io())).toBe(2)
    expect(await HouseDocs.run(["--all"], io())).toBe(2)
    expect(lines).toEqual([
      `error: ${HouseDocs.USAGE}`,
      `error: ${HouseDocs.USAGE}`,
      `error: ${HouseDocs.USAGE}`,
    ])
  })
})
