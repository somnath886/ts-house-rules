import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallToolIgnores } from "./install-tool-ignores.mjs"

let root
const write = (file, text) => writeFileSync(join(root, file), text)
const pkg = (data) => write("package.json", JSON.stringify(data))

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-tool-ignores-"))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe("InstallToolIgnores.advice", () => {
  it("says nothing for a project with neither tool", () => {
    pkg({ dependencies: { next: "16.0.0" } })
    expect(InstallToolIgnores.advice(root)).toEqual([])
    rmSync(join(root, "package.json"))
    expect(InstallToolIgnores.advice(root)).toEqual([])
  })
  it("asks for both ignores when a flat config and Prettier do not ignore .claude", () => {
    pkg({ devDependencies: { eslint: "10.0.0", prettier: "3.0.0" } })
    write(
      "eslint.config.mjs",
      '// Repo conventions (.claude/rules/conventions.md)\nexport default [{ ignores: [".next/**"] }]\n',
    )
    write(".prettierignore", "pnpm-lock.yaml\n# .claude is linted\n")
    expect(InstallToolIgnores.advice(root)).toEqual([
      'eslint.config.mjs: add ".claude/**" to its ignores, for example globalIgnores([".claude/**"])',
      ".prettierignore: add the line .claude/",
    ])
  })
  it("accepts the ignore forms a project may already have", () => {
    pkg({ devDependencies: { prettier: "3.0.0" } })
    for (const [config, ignore] of [
      ['globalIgnores([".claude/**"])', ".claude/\n"],
      ["{ ignores: ['.claude/'] }", "/.claude\n"],
      ["{ ignores: [`**/.claude`] }", "  .claude/**  \n"],
      ['{ ignores: ["/.claude/*"] }', "dist\n/.claude/*\n"],
    ]) {
      write("eslint.config.js", config)
      write(".prettierignore", ignore)
      expect(InstallToolIgnores.advice(root)).toEqual([])
    }
  })
  it("reads legacy ESLint ignores from .eslintignore or package.json", () => {
    pkg({ eslintConfig: { root: true } })
    expect(InstallToolIgnores.advice(root)).toEqual([".eslintignore: add the line .claude/"])
    pkg({ eslintConfig: { root: true }, eslintIgnore: ["dist", ".claude/"] })
    expect(InstallToolIgnores.advice(root)).toEqual([])
    pkg({})
    write(".eslintrc.json", "{}")
    write(".eslintignore", ".claude\n")
    expect(InstallToolIgnores.advice(root)).toEqual([])
  })
  it("finds Prettier from a config file or a prettier key", () => {
    pkg({ prettier: { semi: false } })
    expect(InstallToolIgnores.advice(root)).toEqual([".prettierignore: add the line .claude/"])
    pkg({})
    write(".prettierrc", "{}")
    expect(InstallToolIgnores.advice(root)).toEqual([".prettierignore: add the line .claude/"])
  })
})

describe("InstallToolIgnores helpers", () => {
  it("QUOTED matches quoted ignore patterns and not paths inside .claude", () => {
    expect(InstallToolIgnores.QUOTED.test('".claude/**"')).toBe(true)
    expect(InstallToolIgnores.QUOTED.test("'/.claude/'")).toBe(true)
    expect(InstallToolIgnores.QUOTED.test('".claude/rules/conventions.md"')).toBe(false)
    expect(InstallToolIgnores.QUOTED.test("// see .claude/rules")).toBe(false)
  })
  it("LINE matches a whole ignore line only", () => {
    expect(InstallToolIgnores.LINE.test("dist\n.claude/\n")).toBe(true)
    expect(InstallToolIgnores.LINE.test(".claude/skills/\n")).toBe(false)
    expect(InstallToolIgnores.LINE.test("# .claude\n")).toBe(false)
  })
  it("text and first read files, and packageJson survives bad JSON", () => {
    expect(InstallToolIgnores.text(root, "missing")).toBeNull()
    write("b.txt", "b")
    expect(InstallToolIgnores.first(root, ["a.txt", "b.txt"])).toEqual({ file: "b.txt", text: "b" })
    write("package.json", "{")
    expect(InstallToolIgnores.packageJson(root)).toBeNull()
    expect(InstallToolIgnores.depends(null, "eslint")).toBe(false)
  })
})

describe("InstallToolIgnores.findings and applyPrettier", () => {
  const ignore = () => readFileSync(join(root, ".prettierignore"), "utf8")

  it("findings names each tool's missing ignore", () => {
    pkg({ devDependencies: { prettier: "3" } })
    write("eslint.config.mjs", "export default []\n")
    const findings = InstallToolIgnores.findings(root)
    expect(findings.eslint).toMatch(/^eslint\.config\.mjs: add/)
    expect(findings.prettier).toBe(".prettierignore: add the line .claude/")
    expect(InstallToolIgnores.advice(root)).toEqual([findings.eslint, findings.prettier])
  })
  it("applyPrettier creates the file, appends to one, and does nothing the second time", () => {
    pkg({ devDependencies: { prettier: "3" } })
    expect(InstallToolIgnores.applyPrettier(root)).toBe(true)
    expect(ignore()).toBe(".claude/\n")
    expect(InstallToolIgnores.applyPrettier(root)).toBe(false)
    expect(ignore()).toBe(".claude/\n")
    write(".prettierignore", "dist\r\nout")
    expect(InstallToolIgnores.applyPrettier(root)).toBe(true)
    expect(ignore()).toBe("dist\r\nout\r\n.claude/\r\n")
    expect(InstallToolIgnores.findings(root).prettier).toBeNull()
  })
  it("applyPrettier never writes through a symlink", () => {
    pkg({ devDependencies: { prettier: "3" } })
    write("target", "mine\n")
    symlinkSync(join(root, "target"), join(root, ".prettierignore"))
    expect(() => InstallToolIgnores.applyPrettier(root)).toThrow(
      /^refused \(symlink\): \.prettierignore/,
    )
    expect(readFileSync(join(root, "target"), "utf8")).toBe("mine\n")
  })
  it("applyPrettier leaves a project without Prettier alone, and never touches ESLint", () => {
    pkg({ dependencies: { next: "16.0.0" } })
    write("eslint.config.mjs", "export default []\n")
    expect(InstallToolIgnores.applyPrettier(root)).toBe(false)
    expect(existsSync(join(root, ".prettierignore"))).toBe(false)
    expect(readFileSync(join(root, "eslint.config.mjs"), "utf8")).toBe("export default []\n")
  })
})
