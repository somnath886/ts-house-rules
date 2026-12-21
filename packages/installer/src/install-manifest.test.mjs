import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallManifest } from "./install-manifest.mjs"

let dir

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "install-manifest-"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("InstallManifest", () => {
  it("hashes text with sha256", () => {
    expect(InstallManifest.hash("a")).toBe(
      "ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb",
    )
  })
  it("reads an empty manifest when the file is missing", () => {
    expect(InstallManifest.read(dir)).toEqual(InstallManifest.empty())
  })
  it("writes sorted maps and reads them back", () => {
    const manifest = {
      version: "1.0.0",
      stacks: ["next"],
      files: { "skills/b/SKILL.md": "2", "rules/house-a.md": "1" },
      kept: { "skills/c/SKILL.md": "3" },
    }
    InstallManifest.write(dir, manifest)
    const text = readFileSync(join(dir, InstallManifest.FILE), "utf8")
    expect(text.indexOf("rules/house-a.md")).toBeLessThan(text.indexOf("skills/b/SKILL.md"))
    expect(text.endsWith("}\n")).toBe(true)
    expect(InstallManifest.read(dir)).toEqual({
      ...manifest,
      hook: null,
      settingsCreated: false,
      skip: [],
      declined: [],
      kits: null,
      kitsDir: null,
      kitFiles: {},
      kitKept: {},
      links: [],
      copies: {},
      ignored: [],
    })
    InstallManifest.write(dir, {
      ...manifest,
      links: ["skills/b", "../b", "skills/b/SKILL.md", 7, "rules/house-a.md"],
      copies: { "rules/house-a.md": "1", "../b": "2" },
    })
    expect(InstallManifest.read(dir)).toMatchObject({
      links: ["rules/house-a.md", "skills/b"],
      copies: { "rules/house-a.md": "1" },
      ignored: ["../b"],
    })
    InstallManifest.write(dir, {
      ...manifest,
      kits: ["result"],
      kitsDir: "",
      kitFiles: { "lib/shared/result.ts": "h", "../escape.ts": "x" },
    })
    const kitted = InstallManifest.read(dir)
    expect(kitted.kits).toEqual(["result"])
    expect(kitted.kitFiles).toEqual({ "lib/shared/result.ts": "h" })
    expect(kitted.ignored).toEqual(["../escape.ts"])
    InstallManifest.write(dir, { ...manifest, hook: false })
    expect(InstallManifest.read(dir).hook).toBe(false)
  })
  it("round-trips the skipped names, the declined paths and who made settings.json", () => {
    InstallManifest.write(dir, {
      version: "1.0.0",
      stacks: [],
      settingsCreated: true,
      skip: ["write-tests", "house-next"],
      declined: ["skills/b/SKILL.md", "rules/house-vite.md"],
      files: {},
      kept: {},
    })
    const read = InstallManifest.read(dir)
    expect(read.settingsCreated).toBe(true)
    expect(read.skip).toEqual(["house-next", "write-tests"])
    expect(read.declined).toEqual(["rules/house-vite.md", "skills/b/SKILL.md"])
  })
  it("drops skipped names and declined paths the installer could not have written", () => {
    writeFileSync(
      join(dir, InstallManifest.FILE),
      JSON.stringify({
        settingsCreated: "yes",
        skip: ["ok-name", "../up", 3, "Caps"],
        declined: ["skills/a/SKILL.md", "../CLAUDE.md", 7],
      }),
    )
    const read = InstallManifest.read(dir)
    expect(read.settingsCreated).toBe(false)
    expect(read.skip).toEqual(["ok-name"])
    expect(read.declined).toEqual(["skills/a/SKILL.md"])
    expect(read.ignored).toEqual(["../CLAUDE.md", "7"])
  })
  it("drops malformed fields", () => {
    writeFileSync(join(dir, InstallManifest.FILE), JSON.stringify({ version: 1, files: [] }))
    expect(InstallManifest.read(dir)).toEqual(InstallManifest.empty())
  })
  it("ignores paths the installer never ships, so they are never touched", () => {
    const bad = [
      "../../outside/victim.txt",
      "../CLAUDE.md",
      "/etc/hosts",
      "rules/../../CLAUDE.md",
      "skills/x/../../../a",
      "skills\\x\\SKILL.md",
      "settings.json",
      "rules/security.md",
      "skills//SKILL.md",
    ]
    const files = Object.fromEntries(bad.map((path) => [path, "h"]))
    files["rules/house-core.md"] = "ok"
    files["skills/new-component/SKILL.md"] = 5
    writeFileSync(
      join(dir, InstallManifest.FILE),
      JSON.stringify({ files, kept: { "../x": "h", "hooks/commit-hygiene.mjs": "k" } }),
    )
    const read = InstallManifest.read(dir)
    expect(read.files).toEqual({ "rules/house-core.md": "ok" })
    expect(read.kept).toEqual({ "hooks/commit-hygiene.mjs": "k" })
    expect(read.ignored).toEqual([...bad, "skills/new-component/SKILL.md", "../x"])
  })
  it("isShippedPath accepts only the shapes the installer writes", () => {
    expect(InstallManifest.isShippedPath("rules/house-next.md")).toBe(true)
    expect(InstallManifest.isShippedPath("skills/a11y-audit/SKILL.md")).toBe(true)
    expect(InstallManifest.isShippedPath("skills/a/ref/notes.md")).toBe(true)
    expect(InstallManifest.isShippedPath("hooks/commit-hygiene.mjs")).toBe(true)
    expect(InstallManifest.isShippedPath("agents/code-writer.md")).toBe(true)
    expect(InstallManifest.isShippedPath("agents/nested/code-writer.md")).toBe(false)
    expect(InstallManifest.isShippedPath("agents/Code_Writer.md")).toBe(false)
    expect(InstallManifest.isShippedPath("agents/../settings.json")).toBe(false)
    expect(InstallManifest.isShippedPath("skills/a/..")).toBe(false)
    expect(InstallManifest.isShippedPath("hooks/other.mjs")).toBe(false)
    expect(InstallManifest.isShippedPath(7)).toBe(false)
  })
  it("reads and writes neither a symlinked manifest nor one in a symlinked folder", () => {
    const target = join(dir, "target.json")
    writeFileSync(target, "{}")
    symlinkSync(target, join(dir, InstallManifest.FILE))
    const folder = join(dir, "folder")
    symlinkSync(dir, folder)
    for (const claudeDir of [dir, folder]) {
      expect(() => InstallManifest.read(claudeDir)).toThrow(/^refused \(symlink\)/)
      expect(() => InstallManifest.write(claudeDir, InstallManifest.empty())).toThrow(
        /^refused \(symlink\)/,
      )
    }
    expect(readFileSync(target, "utf8")).toBe("{}")
  })
  it("throws on invalid JSON and on a non-object", () => {
    writeFileSync(join(dir, InstallManifest.FILE), "{")
    expect(() => InstallManifest.read(dir)).toThrow("not valid JSON")
    writeFileSync(join(dir, InstallManifest.FILE), "[]")
    expect(() => InstallManifest.read(dir)).toThrow("not an object")
  })
})
