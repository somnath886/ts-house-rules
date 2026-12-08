import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallKits } from "./install-kits.mjs"

let source
let root
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const pkg = (base, data) => put(base, "package.json", JSON.stringify(data))

beforeEach(() => {
  source = mkdtempSync(join(tmpdir(), "install-kits-src-"))
  root = mkdtempSync(join(tmpdir(), "install-kits-dst-"))
  put(source, "result.ts", 'import { z } from "zod/v4"\nexport class Result {}\n')
  put(source, "result.md", "# result.ts\n")
  put(source, "result.test.ts", 'import { Result } from "./result"\n')
  put(source, "api/base.ts", 'import { Result } from "../result"\nexport class BaseApiService {}\n')
  put(source, "api/base.md", "# base.ts\n")
  put(source, "api/axios-api-transport.ts", 'import axios from "axios"\n')
  put(source, "README.md", "not a kit file\n")
})
afterEach(() => {
  rmSync(source, { recursive: true, force: true })
  rmSync(root, { recursive: true, force: true })
})

describe("InstallKits.parse", () => {
  it("adds required kits, orders them and accepts none", () => {
    expect(InstallKits.parse("api-client")).toEqual(["result", "api-client"])
    expect(InstallKits.parse("Result, API-CLIENT")).toEqual(["result", "api-client"])
    expect(InstallKits.parse("none")).toEqual([])
    expect(InstallKits.parse("")).toEqual([])
  })
  it("refuses an unknown kit", () => {
    expect(() => InstallKits.parse("result,auth")).toThrow("unknown kit: auth")
  })
})

describe("InstallKits.normalizeDir", () => {
  it("cleans a folder and refuses one outside the project", () => {
    expect(InstallKits.normalizeDir(null)).toBe("")
    expect(InstallKits.normalizeDir("./apps/web/")).toBe("apps/web")
    expect(InstallKits.normalizeDir(".")).toBe("")
    expect(() => InstallKits.normalizeDir("../other")).toThrow("inside the project")
    expect(() => InstallKits.normalizeDir("/etc")).toThrow("inside the project")
  })
})

describe("InstallKits.layout", () => {
  it("puts Next kits in lib/shared and lib/client with the @/ alias", () => {
    pkg(root, { dependencies: { next: "16.0.0" } })
    expect(InstallKits.layout(root, null)).toEqual({
      kind: "next",
      dir: "",
      shared: "lib/shared",
      client: "lib/client",
      resultImport: 'from "@/lib/shared/result"',
    })
  })
  it("follows a Next app that keeps its code in src/", () => {
    pkg(root, { dependencies: { next: "16.0.0" } })
    mkdirSync(join(root, "src", "app"), { recursive: true })
    expect(InstallKits.layout(root, null).shared).toBe("src/lib/shared")
  })
  it("puts Vite kits in src/shared and src/client", () => {
    pkg(root, { devDependencies: { vite: "7.0.0" } })
    expect(InstallKits.layout(root, null)).toMatchObject({
      kind: "vite",
      shared: "src/shared",
      client: "src/client",
      resultImport: 'from "@/shared/result"',
    })
  })
  it("puts a library's kits in src/ with relative imports", () => {
    pkg(root, { name: "lib", exports: { ".": "./src/index.ts" } })
    expect(InstallKits.layout(root, null)).toMatchObject({
      kind: "library",
      shared: "src",
      client: "src",
      resultImport: 'from "../result"',
    })
  })
  it("asks for --kits-dir in a workspace and uses that folder's stack", () => {
    pkg(root, { private: true })
    put(root, "pnpm-workspace.yaml", "packages:\n  - apps/*\n  - packages/*\n")
    expect(() => InstallKits.layout(root, null)).toThrow("--kits-dir")
    pkg(join(root, "apps/web"), { dependencies: { next: "16.0.0" } })
    expect(InstallKits.layout(root, "apps/web")).toMatchObject({
      kind: "next",
      shared: "apps/web/lib/shared",
      client: "apps/web/lib/client",
    })
    pkg(join(root, "packages/core"), { name: "@x/core" })
    expect(InstallKits.layout(root, "packages/core")).toMatchObject({
      kind: "library",
      shared: "packages/core/src",
    })
    expect(() => InstallKits.layout(root, "packages/missing")).toThrow("no such folder")
  })
})

describe("InstallKits.sources", () => {
  it("copies the chosen kits to the layout and rewrites the one result import", () => {
    pkg(root, { dependencies: { next: "16.0.0" } })
    const layout = InstallKits.layout(root, null)
    const sources = InstallKits.sources(source, ["result", "api-client"], layout, { axios: false })
    expect([...sources.keys()]).toEqual([
      "lib/client/api/base.md",
      "lib/client/api/base.ts",
      "lib/shared/result.md",
      "lib/shared/result.test.ts",
      "lib/shared/result.ts",
    ])
    expect(sources.get("lib/client/api/base.ts")).toContain('from "@/lib/shared/result"')
    expect(sources.get("lib/client/api/base.ts")).not.toContain('"../result"')
    expect(sources.get("lib/shared/result.ts")).toContain('from "zod/v4"')
  })
  it("adds the axios transport only for a project that uses axios", () => {
    pkg(root, { dependencies: { next: "16.0.0", axios: "1.0.0" } })
    const layout = InstallKits.layout(root, null)
    expect(InstallKits.usesAxios(root, layout)).toBe(true)
    const sources = InstallKits.sources(source, ["result", "api-client"], layout, { axios: true })
    expect(sources.has("lib/client/api/axios-api-transport.ts")).toBe(true)
  })
  it("copies only the result kit when it is the only one chosen", () => {
    pkg(root, { name: "lib" })
    const layout = InstallKits.layout(root, null)
    const sources = InstallKits.sources(source, ["result"], layout, { axios: false })
    expect([...sources.keys()]).toEqual(["src/result.md", "src/result.test.ts", "src/result.ts"])
  })
  it("keeps relative imports in a library", () => {
    pkg(root, { name: "lib" })
    const layout = InstallKits.layout(root, null)
    const sources = InstallKits.sources(source, ["result", "api-client"], layout, { axios: false })
    expect(sources.get("src/api/base.ts")).toContain('from "../result"')
  })
})

describe("InstallKits.normalize", () => {
  it("ignores what formatters change", () => {
    const ours = 'export const a = f(\n  (x) => x,\n  "y",\n)\n'
    const theirs = "export const a = f(x => x, 'y');\n"
    expect(InstallKits.normalize(ours)).toBe(InstallKits.normalize(theirs))
  })
  it("still sees a real edit", () => {
    expect(InstallKits.normalize('f("a")')).not.toBe(InstallKits.normalize('f("b")'))
    expect(InstallKits.normalize("f(a, b)")).not.toBe(InstallKits.normalize("f(a)"))
  })
})

describe("InstallKits helpers", () => {
  it("files lists only kit files, and allowedPaths every place they can go", () => {
    expect(InstallKits.files(source)).toEqual([
      "api/axios-api-transport.ts",
      "api/base.md",
      "api/base.ts",
      "result.md",
      "result.test.ts",
      "result.ts",
    ])
    pkg(root, { dependencies: { next: "16.0.0" } })
    const allowed = InstallKits.allowedPaths(source, InstallKits.layout(root, null))
    expect(allowed.has("lib/client/api/axios-api-transport.ts")).toBe(true)
    expect(allowed.has("lib/shared/result.ts")).toBe(true)
    expect(allowed.has("CLAUDE.md")).toBe(false)
  })
  it("missingDependencies asks for zod", () => {
    pkg(root, { dependencies: { next: "16.0.0" } })
    const layout = InstallKits.layout(root, null)
    expect(InstallKits.missingDependencies(root, layout, ["result"])).toEqual(["zod"])
    expect(InstallKits.missingDependencies(root, layout, [])).toEqual([])
    pkg(root, { dependencies: { next: "16.0.0", zod: "4.0.0" } })
    expect(InstallKits.missingDependencies(root, layout, ["result"])).toEqual([])
  })
  it("kitOf, target, rewrite and isWorkspace", () => {
    expect(InstallKits.kitOf("api/base.ts")).toBe("api-client")
    expect(InstallKits.kitOf("result.ts")).toBe("result")
    const layout = { shared: "s", client: "c", resultImport: 'from "@/x"' }
    expect(InstallKits.target(layout, "api/a.ts")).toBe("c/api/a.ts")
    expect(InstallKits.target(layout, "result.ts")).toBe("s/result.ts")
    expect(InstallKits.rewrite(layout, "result.ts", 'from "../result"')).toBe('from "../result"')
    pkg(root, { workspaces: ["packages/*"] })
    expect(InstallKits.isWorkspace(root)).toBe(true)
  })
})
