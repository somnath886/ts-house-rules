import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsConfig } from "./docs-config.mjs"

let root

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "docs-config-"))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("DocsConfig.from and normalize", () => {
  it("fills every default and lets requireDocs follow roots", () => {
    const config = DocsConfig.from({})
    expect(config.roots).toEqual([""])
    expect(config.requireDocs).toEqual([""])
    expect(config.barrels).toEqual(["index"])
    expect(config.baseline).toBe("house-docs-baseline.json")
    expect(config.languages).toContain("tsx")
    expect(config.baselineRules).toEqual(DocsFindings.RULES)
    expect(config.barrelRules).toEqual(["stale"])
    expect(config.orphanDirs).toEqual([])
    const custom = DocsConfig.from({ docs: { roots: ["./src/", "lib"] } })
    expect(custom.roots).toEqual(["src", "lib"])
    expect(custom.requireDocs).toEqual(["src", "lib"])
  })

  it("replaces a default list instead of merging it and cleans paths and languages", () => {
    const config = DocsConfig.from({
      lint: { anything: true },
      docs: {
        requireDocs: ["src/lib"],
        privateDirs: ["src\\local"],
        languages: ["TS"],
        skipDirs: ["gen"],
        baseline: "tools/docs-baseline.json",
      },
    })
    expect(config.requireDocs).toEqual(["src/lib"])
    expect(config.privateDirs).toEqual(["src/local"])
    expect(DocsConfig.from({ docs: { orphanDirs: ["./lib/kit/", "."] } }).orphanDirs).toEqual([
      "lib/kit",
      "",
    ])
    expect(config.languages).toEqual(["ts"])
    expect(config.skipDirs).toEqual(["gen"])
    expect(config.baseline).toBe("tools/docs-baseline.json")
  })

  it("refuses a non-object config, unknown keys and wrong types", () => {
    expect(() => DocsConfig.from(null, "x.mjs")).toThrow("x.mjs: must export an object")
    expect(() => DocsConfig.from({ docs: [] })).toThrow("`docs` must be an object")
    expect(() => DocsConfig.from({ docs: { rots: [] } })).toThrow("unknown key `docs.rots`")
    expect(() => DocsConfig.from({ docs: { roots: "src" } })).toThrow(
      "`docs.roots` must be an array of non-empty strings",
    )
    expect(() => DocsConfig.from({ docs: { roots: [""] } })).toThrow(/non-empty strings/)
    expect(() => DocsConfig.from({ docs: { orphanDirs: "lib" } })).toThrow(
      "`docs.orphanDirs` must be an array of non-empty strings",
    )
    expect(() => DocsConfig.from({ docs: { orphanDirs: [""] } })).toThrow(/non-empty strings/)
    expect(() => DocsConfig.from({ docs: { extensions: ["ts"] } })).toThrow(/starts with a dot/)
    expect(() => DocsConfig.from({ docs: { baseline: "" } })).toThrow(/non-empty string/)
    expect(DocsConfig.from({ docs: { requireDocs: null } }).requireDocs).toEqual([""])
  })

  it("takes only known rule names for the baselined rules and the barrel rules", () => {
    const config = DocsConfig.from({
      docs: { baselineRules: ["params", "codeblock"], barrelRules: ["stale", "undoc"] },
    })
    expect(config.baselineRules).toEqual(["params", "codeblock"])
    expect(config.barrelRules).toEqual(["stale", "undoc"])
    expect(DocsConfig.from({ docs: { baselineRules: [] } }).baselineRules).toEqual([])
    expect(() => DocsConfig.from({ docs: { baselineRules: ["param"] } })).toThrow(
      /`docs.baselineRules` takes only nodoc, .*; not param/,
    )
    expect(() => DocsConfig.from({ docs: { barrelRules: ["nodoc", "parse"] } })).toThrow(
      /`docs.barrelRules` takes only stale, undoc, .*; not nodoc, parse/,
    )
  })

  it("normalises a path to repo-relative posix form", () => {
    expect(DocsConfig.path(".")).toBe("")
    expect(DocsConfig.path("./")).toBe("")
    expect(DocsConfig.path("./packages/a/")).toBe("packages/a")
    expect(DocsConfig.path("a\\b")).toBe("a/b")
  })
})

describe("DocsConfig.load and read", () => {
  it("uses the defaults when nothing is configured", async () => {
    expect(await DocsConfig.read(root)).toEqual({ origin: null, value: {} })
    expect((await DocsConfig.load(root)).roots).toEqual([""])
    writeFileSync(join(root, "package.json"), '{ "name": "x" }')
    expect((await DocsConfig.read(root)).origin).toBe(null)
  })

  it("reads the package.json house key", async () => {
    writeFileSync(join(root, "package.json"), '{ "house": { "docs": { "roots": ["src"] } } }')
    expect((await DocsConfig.read(root)).origin).toBe("package.json#house")
    expect((await DocsConfig.load(root)).roots).toEqual(["src"])
  })

  it("prefers house.config.mjs and reads its default export", async () => {
    writeFileSync(join(root, "package.json"), '{ "house": { "docs": { "roots": ["src"] } } }')
    writeFileSync(
      join(root, "house.config.mjs"),
      'export default { docs: { roots: ["lib"], barrels: ["index", "mod"] } }\n',
    )
    const config = await DocsConfig.load(root)
    expect(config.roots).toEqual(["lib"])
    expect(config.barrels).toEqual(["index", "mod"])
  })

  it("reads an explicit config file relative to the root, and fails when it is missing", async () => {
    writeFileSync(join(root, "house.config.mjs"), 'export default { docs: { roots: ["lib"] } }\n')
    writeFileSync(join(root, "other.mjs"), 'export default { docs: { roots: ["src"] } }\n')
    expect((await DocsConfig.read(root, "other.mjs")).origin).toBe("other.mjs")
    expect((await DocsConfig.load(root, "other.mjs")).roots).toEqual(["src"])
    expect((await DocsConfig.load(root, join(root, "other.mjs"))).roots).toEqual(["src"])
    await expect(DocsConfig.load(root, "gone.mjs")).rejects.toThrow(
      `house config not found: ${join(root, "gone.mjs")}`,
    )
  })

  it("names the file in its errors", async () => {
    writeFileSync(join(root, "house.config.mjs"), "export default { docs: { nope: 1 } }\n")
    await expect(DocsConfig.load(root)).rejects.toThrow("house.config.mjs: unknown key `docs.nope`")
  })
})
