import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ColdInstall } from "./cold-install.mjs"
import { ReleasePackages } from "./release-packages.mjs"

const tarballs = { plugin: "/tmp/t/plugin.tgz", docs: "/tmp/t/docs.tgz" }
const [first, second] = ColdInstall.CELLS
const scratch = []

function temp() {
  const dir = mkdtempSync(join(tmpdir(), "cold-install-"))
  scratch.push(dir)
  return dir
}

function scripted(overrides = {}) {
  const calls = []
  const exec = (command, args, cwd) => {
    const key = args.join(" ")
    const planted = existsSync(join(cwd, "src/BadName.ts"))
    calls.push(planted ? `${key} (planted)` : key)
    const label = calls.at(-1)
    if (label in overrides) return overrides[label]
    if (key.startsWith("install")) return { code: 0, output: "Done in 1s\n" }
    if (key === "exec eslint --version") return { code: 0, output: `v${first.eslint}\n` }
    if (key === "exec tsc --version") return { code: 0, output: `Version ${first.typescript}\n` }
    if (key === "exec eslint --format json .") {
      const messages = ColdInstall.PLANTED_RULES.map((ruleId) => ({ ruleId }))
      return { code: 1, output: JSON.stringify([{ messages }]) }
    }
    if (planted && key === "exec house-docs check")
      return { code: 1, output: "nodoc src/BadName.md\n" }
    if (key === "exec house-docs build") {
      mkdirSync(join(cwd, "docs-site"), { recursive: true })
      writeFileSync(join(cwd, "docs-site", "index.html"), "<!doctype html>")
      return { code: 0, output: "docs: open docs-site/index.html\n" }
    }
    return { code: planted ? 1 : 0, output: "" }
  }
  return { exec, calls }
}

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("ColdInstall.parse and cells", () => {
  it("reads --out and --cell", () => {
    expect(ColdInstall.parse([])).toEqual({ out: null, cell: null })
    expect(ColdInstall.parse(["--out", "/tmp/x"])).toEqual({ out: "/tmp/x", cell: null })
    expect(ColdInstall.parse(["--cell", "eslint9-ts5", "--out", "x"])).toEqual({
      out: "x",
      cell: "eslint9-ts5",
    })
  })
  it("throws the usage line for an unknown flag or a missing value", () => {
    expect(() => ColdInstall.parse(["--nope", "x"])).toThrow(ColdInstall.USAGE)
    expect(() => ColdInstall.parse(["--out"])).toThrow(ColdInstall.USAGE)
    expect(() => ColdInstall.parse(["--out", "--cell"])).toThrow(ColdInstall.USAGE)
  })
  it("covers the newest pair and the oldest supported pair", () => {
    expect(ColdInstall.CELLS).toEqual([
      { name: "eslint10-ts6", eslint: "10.16.0", typescript: "6.0.3", typescriptEslint: "8.75.0" },
      { name: "eslint9-ts5", eslint: "9.39.5", typescript: "5.9.3", typescriptEslint: "8.69.0" },
    ])
    expect(ColdInstall.cells(null)).toBe(ColdInstall.CELLS)
    expect(ColdInstall.cells("eslint9-ts5")).toEqual([second])
    expect(() => ColdInstall.cells("eslint8")).toThrow(
      /unknown cell: eslint8 \(expected eslint10-ts6/,
    )
  })
  it("keeps the oldest cell inside the published peer ranges", () => {
    const [, plugin, docs] = ReleasePackages.PUBLISHED
    const peers = ReleasePackages.manifest(docs).peerDependencies
    expect(peers.typescript).toBe(`>=${second.typescript} <6.1.0`)
    expect(peers["typescript-eslint"]).toBe(`^${second.typescriptEslint}`)
    expect(ReleasePackages.manifest(plugin).peerDependencies.eslint).toBe("^9.39.0 || ^10.0.0")
  })
})

describe("ColdInstall.outside", () => {
  it("accepts only a folder outside the repository", () => {
    expect(ColdInstall.outside("/repo/x", "/repo")).toBe(false)
    expect(ColdInstall.outside("/repo", "/repo")).toBe(false)
    expect(ColdInstall.outside("/repo-two/x", "/repo")).toBe(true)
    expect(ColdInstall.outside("/tmp/x", "/repo")).toBe(true)
    expect(ColdInstall.outside(join(ReleasePackages.ROOT, "packages"))).toBe(false)
  })
})

describe("ColdInstall.files", () => {
  it("pins every version and installs both packages from the tarballs", () => {
    const files = ColdInstall.files(second, tarballs)
    expect([...files.keys()]).toEqual([
      "package.json",
      "house.config.mjs",
      "eslint.config.mjs",
      "src/price-format.ts",
      "src/price-format.md",
      "src/price-format.test.ts",
    ])
    const manifest = JSON.parse(files.get("package.json"))
    expect(manifest.packageManager).toBe("pnpm@10.34.5")
    expect(manifest.devDependencies).toEqual({
      "@ts-house-rules/docs": "file:/tmp/t/docs.tgz",
      eslint: "9.39.5",
      "eslint-plugin-ts-house-rules": "file:/tmp/t/plugin.tgz",
      typescript: "5.9.3",
      "typescript-eslint": "8.69.0",
    })
  })
  it("configures ESLint through HousePlugin.configure and one house config", () => {
    const files = ColdInstall.files(first, tarballs)
    expect(files.get("eslint.config.mjs")).toContain("...HousePlugin.configure(house),")
    expect(files.get("eslint.config.mjs")).toContain('from "eslint-plugin-ts-house-rules"')
    expect(files.get("house.config.mjs")).toContain('docs: { roots: ["src"] },')
    expect(files.get("src/price-format.ts")).not.toMatch(/\/\/|\/\*/)
  })
  it("plants one file that breaks naming, comments, tests and docs", () => {
    expect([...ColdInstall.planted().keys()]).toEqual(["src/BadName.ts"])
    expect(ColdInstall.planted().get("src/BadName.ts")).toMatch(/^\/\/ planted\n/)
  })
})

describe("ColdInstall.write and exec", () => {
  it("writes files into nested folders", () => {
    const dir = temp()
    ColdInstall.write(dir, new Map([["a/b/c.txt", "one\n"]]))
    expect(readFileSync(join(dir, "a/b/c.txt"), "utf8")).toBe("one\n")
  })
  it("returns the exit code with stdout and stderr together", () => {
    const script = "console.log('out'); console.error('err'); process.exit(3)"
    expect(ColdInstall.exec(process.execPath, ["-e", script], temp())).toEqual({
      code: 3,
      output: "out\nerr\n",
    })
  })
  it("reports a command that cannot start as a failure", () => {
    const result = ColdInstall.exec("no-such-command-here", [], temp())
    expect(result.code).toBe(1)
    expect(result.output).toMatch(/ENOENT/)
  })
})

describe("ColdInstall.warnings and ruleIds", () => {
  it("keeps WARN lines and the whole peer dependency block", () => {
    const output = [
      " WARN  deprecated thing@1.0.0: old",
      "Progress: resolved 1",
      " WARN  Issues with peer dependencies found",
      ".",
      "└─┬ sample 1.0.0",
      "  └── ✕ unmet peer eslint@^10: found 9.39.5",
      "",
      "Done in 1s",
    ].join("\n")
    expect(ColdInstall.warnings(output)).toEqual([
      "WARN  deprecated thing@1.0.0: old",
      "WARN  Issues with peer dependencies found",
      ".",
      "└─┬ sample 1.0.0",
      "└── ✕ unmet peer eslint@^10: found 9.39.5",
    ])
    expect(ColdInstall.warnings("Done in 1s\n")).toEqual([])
  })
  it("lists the rule ids of an ESLint JSON report, or nothing when it is not JSON", () => {
    const report = [
      { messages: [{ ruleId: "house/no-comments" }, { ruleId: "house/file-naming" }] },
      { messages: [{ ruleId: "house/no-comments" }] },
    ]
    expect(ColdInstall.ruleIds(JSON.stringify(report))).toEqual([
      "house/file-naming",
      "house/no-comments",
    ])
    expect(ColdInstall.ruleIds("Oops")).toEqual([])
  })
})

describe("ColdInstall.check", () => {
  it("installs into an empty store beside the project, then runs every tool clean and planted", () => {
    const dir = join(temp(), "cell")
    const { exec, calls } = scripted()
    const lines = []
    const result = ColdInstall.check(first, dir, tarballs, {
      exec,
      log: (line) => lines.push(line),
    })
    expect(result).toEqual({ cell: "eslint10-ts6", problems: [], warnings: [] })
    expect(calls).toEqual([
      `install --ignore-workspace --store-dir ${dir}-store`,
      "exec eslint --version",
      "exec tsc --version",
      "exec eslint .",
      "exec house-repo-check",
      "exec house-docs check",
      "exec eslint --format json . (planted)",
      "exec house-repo-check (planted)",
      "exec house-docs check (planted)",
      "exec house-docs build (planted)",
      "exec house-docs check (planted)",
    ])
    expect(existsSync(join(dir, "src/price-format.md"))).toBe(true)
    expect(lines).toContain("[eslint10-ts6] $ pnpm install -> exit 0")
    expect(lines).toContain(
      "[eslint10-ts6] $ eslint . (planted) -> exit 1: house/file-naming, house/no-comments, house/sibling-test",
    )
  })
  it("stops after a failed install and reports its warnings", () => {
    const { exec, calls } = scripted()
    const dir = join(temp(), "cell")
    const failing = (command, args, cwd) =>
      args[0] === "install"
        ? { code: 1, output: " WARN  something\nERR_PNPM_FETCH_404\n" }
        : exec(command, args, cwd)
    const result = ColdInstall.check(first, dir, tarballs, { exec: failing, log: () => {} })
    expect(result.problems).toEqual(["pnpm install: exit 1, expected 0"])
    expect(result.warnings).toEqual(["WARN  something"])
    expect(calls).toEqual([])
  })
  it("names a wrong version, a clean run that fails and a planted run that passes", () => {
    const { exec } = scripted({
      "exec tsc --version": { code: 0, output: "Version 5.0.0\n" },
      "exec house-repo-check": { code: 1, output: "kebab src/x.ts\n" },
      "exec eslint --format json . (planted)": { code: 0, output: "[]" },
      "exec house-docs check (planted)": { code: 0, output: "house-docs: ok\n" },
      "exec house-docs build (planted)": { code: 1, output: "error\n" },
    })
    const result = ColdInstall.check(first, join(temp(), "cell"), tarballs, { exec, log: () => {} })
    expect(result.problems).toEqual([
      "tsc is not 6.0.3",
      "house-repo-check: exit 1, expected 0",
      "eslint . (planted): exit 0, expected 1",
      "eslint . (planted): house/file-naming did not fire",
      "eslint . (planted): house/no-comments did not fire",
      "eslint . (planted): house/sibling-test did not fire",
      "house-docs check (planted): exit 0, expected 1",
      "house-docs check (planted): no nodoc finding",
      "house-docs build: exit 1, expected 0",
      "house-docs build: no docs-site/index.html",
      "house-docs check (after build): exit 0, expected 1",
    ])
  })
})

describe("ColdInstall.run", () => {
  it("returns 2 for bad arguments, a folder inside the repository or one that is not empty", () => {
    const errors = []
    const io = { log: () => {}, error: (line) => errors.push(line) }
    expect(ColdInstall.run(["--nope", "x"], io)).toBe(2)
    expect(ColdInstall.run(["--out", "/tmp/x", "--cell", "nope"], io)).toBe(2)
    expect(ColdInstall.run(["--out", join(ReleasePackages.ROOT, "cold")], io)).toBe(2)
    const full = temp()
    writeFileSync(join(full, "keep.txt"), "mine")
    expect(ColdInstall.run(["--out", full], io)).toBe(2)
    expect(errors[0]).toBe(ColdInstall.USAGE)
    expect(errors[1]).toMatch(/^unknown cell: nope/)
    expect(errors[2]).toMatch(/^cold-install: --out must be outside the repository: /)
    expect(errors[3]).toBe(`cold-install: --out must be new or empty: ${full}`)
    expect(readFileSync(join(full, "keep.txt"), "utf8")).toBe("mine")
  })
  it("packs both packages, runs the chosen cell and returns 0 or 1", { timeout: 60000 }, () => {
    const out = join(temp(), "out")
    const lines = []
    const errors = []
    const io = { log: (line) => lines.push(line), error: (line) => errors.push(line) }
    expect(
      ColdInstall.run(["--out", out, "--cell", "eslint10-ts6"], { ...io, ...scripted() }),
    ).toBe(0)
    expect(existsSync(join(out, "tarballs", "eslint-plugin-ts-house-rules-0.5.0.tgz"))).toBe(true)
    expect(existsSync(join(out, "tarballs", "ts-house-rules-docs-0.5.0.tgz"))).toBe(true)
    expect(lines).toContain("cold-install: eslint10-ts6 install warnings: none")
    expect(lines.at(-1)).toBe("cold-install: eslint10-ts6 ok")
    const again = join(temp(), "out")
    const broken = scripted({ "exec eslint .": { code: 2, output: "config error\n" } })
    expect(ColdInstall.run(["--out", again, "--cell", "eslint10-ts6"], { ...io, ...broken })).toBe(
      1,
    )
    expect(errors).toEqual(["cold-install: eslint10-ts6: eslint .: exit 2, expected 0"])
  })
  it("without --out works in a temporary folder and removes it", { timeout: 60000 }, () => {
    const lines = []
    const io = { log: (line) => lines.push(line), error: () => {}, ...scripted() }
    expect(ColdInstall.run(["--cell", "eslint10-ts6"], io)).toBe(0)
    const packed = lines[0].replace("cold-install: packed ", "")
    expect(packed).toMatch(
      /cold-install-[^/\\]+[/\\]tarballs[/\\]eslint-plugin-ts-house-rules-0\.5\.0\.tgz$/,
    )
    expect(existsSync(join(packed, "..", ".."))).toBe(false)
    expect(lines.at(-1)).toBe("cold-install: eslint10-ts6 ok")
  })
  it("is main only for its own path", () => {
    expect(ColdInstall.isMain(import.meta.url, undefined)).toBe(false)
    expect(ColdInstall.isMain(import.meta.url, "/no/such/file.mjs")).toBe(false)
  })
})
