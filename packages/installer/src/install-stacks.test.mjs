import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallStacks } from "./install-stacks.mjs"

let root
const write = (file, text = "{}") => {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-stacks-"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("InstallStacks.parse", () => {
  it("reads commas and spaces in the fixed order", () => {
    expect(InstallStacks.parse("shadcn, NEXT library")).toEqual(["next", "shadcn", "library"])
  })
  it("rejects an unknown stack", () => {
    expect(() => InstallStacks.parse("next,remix")).toThrow("unknown stack: remix")
  })
})

describe("InstallStacks.detect", () => {
  it("finds nothing in an empty folder", () => {
    expect(InstallStacks.detect(root)).toEqual([])
  })
  it("finds next and shadcn from the root package and components.json", () => {
    write("package.json", JSON.stringify({ dependencies: { next: "16.0.0" } }))
    write("components.json")
    expect(InstallStacks.detect(root)).toEqual(["next", "shadcn"])
  })
  it("finds next from a config file alone", () => {
    write("next.config.ts", "")
    expect(InstallStacks.detect(root)).toEqual(["next"])
  })
  it("finds vite, but not beside next in the same package", () => {
    write("package.json", JSON.stringify({ devDependencies: { vite: "8.0.0" } }))
    expect(InstallStacks.detect(root)).toEqual(["vite"])
    write("package.json", JSON.stringify({ dependencies: { next: "16.0.0", vite: "8.0.0" } }))
    expect(InstallStacks.detect(root)).toEqual(["next"])
  })
  it("finds a workspace with a vite app and packages", () => {
    write("pnpm-workspace.yaml", "packages:\n  - packages/*\n")
    write("apps/site/package.json", JSON.stringify({ devDependencies: { vite: "8.0.0" } }))
    write("apps/site/vite.config.ts", "")
    expect(InstallStacks.detect(root)).toEqual(["vite", "library"])
  })
  it("ignores a pnpm-workspace.yaml that only holds settings", () => {
    write("package.json", JSON.stringify({ dependencies: { next: "16.0.0" } }))
    write("pnpm-workspace.yaml", "ignoredBuiltDependencies:\n  - esbuild\n  - sharp\n")
    expect(InstallStacks.detect(root)).toEqual(["next"])
    write("pnpm-workspace.yaml", "packages: []\nonlyBuiltDependencies:\n  - esbuild\n")
    expect(InstallStacks.detect(root)).toEqual(["next"])
    write("package.json", JSON.stringify({ dependencies: { next: "16.0.0" }, workspaces: [] }))
    expect(InstallStacks.detect(root)).toEqual(["next"])
  })
  it("listsPackages reads block and flow lists", () => {
    expect(InstallStacks.listsPackages("packages:\n  - 'apps/*'\n")).toBe(true)
    expect(InstallStacks.listsPackages("# ws\npackages:\n\n  # apps\n  - apps/*\n")).toBe(true)
    expect(InstallStacks.listsPackages('packages: ["packages/*"]\n')).toBe(true)
    expect(InstallStacks.listsPackages("packages: []\n")).toBe(false)
    expect(InstallStacks.listsPackages("packages:\nother:\n  - x\n")).toBe(false)
    expect(InstallStacks.listsPackages("catalog:\n  packages: x\n")).toBe(false)
  })
  it("reads a workspaces object with packages", () => {
    write("package.json", JSON.stringify({ workspaces: { packages: ["libs/*"] } }))
    expect(InstallStacks.detect(root)).toEqual(["library"])
  })
  it("finds a library from packages/*/package.json or a workspaces field", () => {
    write("packages/core/package.json")
    expect(InstallStacks.detect(root)).toEqual(["library"])
    rmSync(join(root, "packages"), { recursive: true })
    write("package.json", JSON.stringify({ workspaces: ["libs/*"] }))
    expect(InstallStacks.detect(root)).toEqual(["library"])
  })
  it("ignores an unreadable package.json", () => {
    write("package.json", "{ not json")
    expect(InstallStacks.detect(root)).toEqual([])
  })
})
