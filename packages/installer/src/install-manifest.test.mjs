import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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
      files: { "skills/b/SKILL.md": "2", "rules/a.md": "1" },
      kept: { "skills/c/SKILL.md": "3" },
    }
    InstallManifest.write(dir, manifest)
    const text = readFileSync(join(dir, InstallManifest.FILE), "utf8")
    expect(text.indexOf("rules/a.md")).toBeLessThan(text.indexOf("skills/b/SKILL.md"))
    expect(text.endsWith("}\n")).toBe(true)
    expect(InstallManifest.read(dir)).toEqual(manifest)
  })
  it("drops malformed fields", () => {
    writeFileSync(join(dir, InstallManifest.FILE), JSON.stringify({ version: 1, files: [] }))
    expect(InstallManifest.read(dir)).toEqual(InstallManifest.empty())
  })
  it("throws on invalid JSON and on a non-object", () => {
    writeFileSync(join(dir, InstallManifest.FILE), "{")
    expect(() => InstallManifest.read(dir)).toThrow("not valid JSON")
    writeFileSync(join(dir, InstallManifest.FILE), "[]")
    expect(() => InstallManifest.read(dir)).toThrow("not an object")
  })
})
