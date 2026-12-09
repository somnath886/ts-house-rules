import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { ReleasePackages } from "./release-packages.mjs"

export class ColdInstall {
  static NAME = "cold-install"

  static USAGE =
    "usage: cold-install [--out <new or empty folder outside the repository>] [--cell <name>]"

  static PNPM = "10.34.5"

  static PLUGIN = "eslint-plugin-ts-house-rules"

  static DOCS = "@ts-house-rules/docs"

  static CELLS = [
    { name: "eslint10-ts6", eslint: "10.16.0", typescript: "6.0.3", typescriptEslint: "8.75.0" },
    { name: "eslint9-ts5", eslint: "9.39.5", typescript: "5.9.3", typescriptEslint: "8.69.0" },
  ]

  static PLANTED_RULES = ["house/file-naming", "house/no-comments", "house/sibling-test"]

  static parse(argv) {
    const options = { out: null, cell: null }
    for (let i = 0; i < argv.length; i += 2) {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith("-")) throw new Error(ColdInstall.USAGE)
      if (argv[i] === "--out") options.out = value
      else if (argv[i] === "--cell") options.cell = value
      else throw new Error(ColdInstall.USAGE)
    }
    return options
  }

  static cells(name) {
    if (name === null) return ColdInstall.CELLS
    const cells = ColdInstall.CELLS.filter((cell) => cell.name === name)
    if (cells.length === 0) {
      const names = ColdInstall.CELLS.map((cell) => cell.name).join(", ")
      throw new Error(`unknown cell: ${name} (expected ${names})`)
    }
    return cells
  }

  static outside(out, root = ReleasePackages.ROOT) {
    const path = relative(resolve(root), resolve(out))
    return path === ".." || path.startsWith(`..${sep}`)
  }

  static files(cell, tarballs) {
    const manifest = {
      name: `cold-install-${cell.name}`,
      version: "0.0.0",
      private: true,
      type: "module",
      packageManager: `pnpm@${ColdInstall.PNPM}`,
      devDependencies: {
        [ColdInstall.DOCS]: `file:${tarballs.docs}`,
        eslint: cell.eslint,
        [ColdInstall.PLUGIN]: `file:${tarballs.plugin}`,
        typescript: cell.typescript,
        "typescript-eslint": cell.typescriptEslint,
      },
    }
    return new Map([
      ["package.json", `${JSON.stringify(manifest, null, 2)}\n`],
      [
        "house.config.mjs",
        [
          `import { defineHouseConfig } from "${ColdInstall.PLUGIN}"`,
          "",
          "export default defineHouseConfig({",
          "  root: import.meta.dirname,",
          "  presets: [],",
          '  roots: ["src"],',
          '  testedRoots: ["src"],',
          '  docs: { roots: ["src"] },',
          "})",
          "",
        ].join("\n"),
      ],
      [
        "eslint.config.mjs",
        [
          'import tseslint from "typescript-eslint"',
          `import { HousePlugin } from "${ColdInstall.PLUGIN}"`,
          'import house from "./house.config.mjs"',
          "",
          "export default [",
          '  { ignores: ["node_modules/**"] },',
          "  ...tseslint.configs.recommended,",
          "  ...HousePlugin.configure(house),",
          "]",
          "",
        ].join("\n"),
      ],
      [
        "src/price-format.ts",
        [
          "export class PriceFormat {",
          "  static cents(amount: number): string {",
          "    return (amount / 100).toFixed(2)",
          "  }",
          "}",
          "",
        ].join("\n"),
      ],
      [
        "src/price-format.md",
        [
          "# price-format.ts",
          "",
          "Layer: `src` (framework-free). Formats amounts held in cents.",
          "",
          "## `PriceFormat`",
          "",
          "Formats a price.",
          "",
          "```ts",
          "class PriceFormat {",
          "  static cents(amount: number): string",
          "}",
          "```",
          "",
          "- `cents(amount)`: the amount in whole units with two decimals.",
          "  - `amount`: the amount in cents.",
          "",
          "## Tests",
          "",
          "`price-format.test.ts`: a whole amount and a fraction.",
          "",
        ].join("\n"),
      ],
      [
        "src/price-format.test.ts",
        [
          'import assert from "node:assert/strict"',
          'import { test } from "node:test"',
          'import { PriceFormat } from "./price-format.ts"',
          "",
          'test("formats cents with two decimals", () => {',
          '  assert.equal(PriceFormat.cents(1250), "12.50")',
          '  assert.equal(PriceFormat.cents(5), "0.05")',
          "})",
          "",
        ].join("\n"),
      ],
    ])
  }

  static planted() {
    return new Map([["src/BadName.ts", ["// planted", "export class BadName {}", ""].join("\n")]])
  }

  static write(dir, files) {
    for (const [path, text] of files) {
      const file = join(dir, path)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
  }

  static exec(command, args, cwd) {
    const result = spawnSync(command, args, { cwd, encoding: "utf8" })
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
    return { code: result.status ?? 1, output: result.error ? `${result.error.message}\n` : output }
  }

  static warnings(output) {
    const lines = output.split(/\r?\n/)
    const found = []
    for (let i = 0; i < lines.length; i += 1) {
      if (/peer dependenc/i.test(lines[i])) {
        while (i < lines.length && lines[i].trim() !== "") {
          found.push(lines[i].trim())
          i += 1
        }
      } else if (/\bWARN\b/.test(lines[i])) found.push(lines[i].trim())
    }
    return found
  }

  static ruleIds(output) {
    try {
      const ids = JSON.parse(output).flatMap((file) => file.messages.map((m) => m.ruleId))
      return [...new Set(ids)].sort()
    } catch {
      return []
    }
  }

  static check(cell, dir, tarballs, { exec = ColdInstall.exec, log = console.log } = {}) {
    const problems = []
    const run = (label, command, args) => {
      const result = exec(command, args, dir)
      log(`[${cell.name}] $ ${label} -> exit ${result.code}`)
      for (const line of result.output.trimEnd().split(/\r?\n/)) {
        if (line.length > 0) log(`[${cell.name}]   ${line}`)
      }
      return result
    }
    const expect = (label, result, code) => {
      if (result.code !== code) problems.push(`${label}: exit ${result.code}, expected ${code}`)
    }
    const tool = (label, args, code) => {
      const result = run(label, "pnpm", ["exec", ...args])
      expect(label, result, code)
      return result
    }
    ColdInstall.write(dir, ColdInstall.files(cell, tarballs))
    const store = `${dir}-store`
    const install = run("pnpm install", "pnpm", [
      "install",
      "--ignore-workspace",
      "--store-dir",
      store,
    ])
    expect("pnpm install", install, 0)
    const warnings = ColdInstall.warnings(install.output)
    if (install.code !== 0) return { cell: cell.name, problems, warnings }
    for (const [bin, version] of [
      ["eslint", cell.eslint],
      ["tsc", cell.typescript],
    ]) {
      const result = tool(`${bin} --version`, [bin, "--version"], 0)
      if (!result.output.includes(version)) problems.push(`${bin} is not ${version}`)
    }
    tool("eslint .", ["eslint", "."], 0)
    tool("house-repo-check", ["house-repo-check"], 0)
    tool("house-docs check", ["house-docs", "check"], 0)
    ColdInstall.write(dir, ColdInstall.planted())
    const linted = exec("pnpm", ["exec", "eslint", "--format", "json", "."], dir)
    const ids = ColdInstall.ruleIds(linted.output)
    log(`[${cell.name}] $ eslint . (planted) -> exit ${linted.code}: ${ids.join(", ")}`)
    expect("eslint . (planted)", linted, 1)
    for (const rule of ColdInstall.PLANTED_RULES) {
      if (!ids.includes(rule)) problems.push(`eslint . (planted): ${rule} did not fire`)
    }
    tool("house-repo-check (planted)", ["house-repo-check"], 1)
    const docs = tool("house-docs check (planted)", ["house-docs", "check"], 1)
    if (!/nodoc/.test(docs.output)) problems.push("house-docs check (planted): no nodoc finding")
    tool("house-docs build", ["house-docs", "build"], 0)
    if (!existsSync(join(dir, "docs-site", "index.html"))) {
      problems.push("house-docs build: no docs-site/index.html")
    }
    const after = tool("house-docs check (after build)", ["house-docs", "check"], 1)
    if (after.output !== docs.output) {
      problems.push("house-docs check (after build): the output differs from before the build")
    }
    return { cell: cell.name, problems, warnings }
  }

  static run(argv, { log = console.log, error = console.error, exec = ColdInstall.exec } = {}) {
    let options
    let cells
    try {
      options = ColdInstall.parse(argv)
      cells = ColdInstall.cells(options.cell)
    } catch (e) {
      error(e.message)
      return 2
    }
    const temporary = options.out === null
    const out = temporary
      ? mkdtempSync(join(tmpdir(), `${ColdInstall.NAME}-`))
      : resolve(options.out)
    try {
      return ColdInstall.runIn(out, cells, { log, error, exec })
    } finally {
      if (temporary) rmSync(out, { recursive: true, force: true })
    }
  }

  static runIn(out, cells, { log, error, exec }) {
    if (!ColdInstall.outside(out)) {
      error(`${ColdInstall.NAME}: --out must be outside the repository: ${out}`)
      return 2
    }
    if (existsSync(out) && readdirSync(out).length > 0) {
      error(`${ColdInstall.NAME}: --out must be new or empty: ${out}`)
      return 2
    }
    const [, plugin, docs] = ReleasePackages.PUBLISHED
    const tarballs = {
      plugin: ReleasePackages.pack(plugin, join(out, "tarballs")),
      docs: ReleasePackages.pack(docs, join(out, "tarballs")),
    }
    log(`${ColdInstall.NAME}: packed ${tarballs.plugin}`)
    log(`${ColdInstall.NAME}: packed ${tarballs.docs}`)
    let failed = false
    for (const cell of cells) {
      const result = ColdInstall.check(cell, join(out, cell.name), tarballs, { exec, log })
      const warnings = result.warnings.length === 0 ? "none" : `\n${result.warnings.join("\n")}`
      log(`${ColdInstall.NAME}: ${cell.name} install warnings: ${warnings}`)
      for (const problem of result.problems) error(`${ColdInstall.NAME}: ${cell.name}: ${problem}`)
      if (result.problems.length > 0) failed = true
      else log(`${ColdInstall.NAME}: ${cell.name} ok`)
    }
    return failed ? 1 : 0
  }

  static isMain(url, entry) {
    if (!entry) return false
    try {
      return realpathSync(fileURLToPath(url)) === realpathSync(entry)
    } catch {
      return false
    }
  }
}

if (ColdInstall.isMain(import.meta.url, process.argv[1])) {
  process.exitCode = ColdInstall.run(process.argv.slice(2))
}
