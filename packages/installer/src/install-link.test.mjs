import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallLink } from "./install-link.mjs"

let dir

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "install-link-"))
  writeFileSync(join(dir, "file"), "x")
  mkdirSync(join(dir, "folder"))
  symlinkSync(join(dir, "file"), join(dir, "to-file"))
  symlinkSync(join(dir, "folder"), join(dir, "to-folder"))
  symlinkSync(join(dir, "nowhere"), join(dir, "dangling"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("InstallLink", () => {
  it("is true for a link to a file, to a folder and to nothing", () => {
    for (const name of ["to-file", "to-folder", "dangling"]) {
      expect(InstallLink.is(join(dir, name))).toBe(true)
    }
  })
  it("is false for a file, a folder and a missing path", () => {
    for (const name of ["file", "folder", "missing", "missing/below", "file/below"]) {
      expect(InstallLink.is(join(dir, name))).toBe(false)
    }
  })
  it("refuse names the link and the fix, and is silent otherwise", () => {
    expect(() => InstallLink.refuse(join(dir, "dangling"), ".claude", "use a folder")).toThrow(
      /^refused \(symlink\): \.claude is a symlink, .*; use a folder$/,
    )
    expect(() => InstallLink.refuse(join(dir, "file"), "file", "-")).not.toThrow()
    expect(() => InstallLink.refuse(join(dir, "missing"), "missing", "-")).not.toThrow()
  })
})
