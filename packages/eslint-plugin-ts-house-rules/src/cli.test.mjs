import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { HouseRepoCheckCli } from "./cli.mjs"

const fixtures = []
const tree = (files) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-cli-")))
  fixtures.push(root)
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), text)
  }
  return root
}
const run = async (argv, cwd) => {
  const out = []
  const err = []
  const code = await HouseRepoCheckCli.main(argv, {
    out: (text) => out.push(text),
    err: (text) => err.push(text),
    cwd,
  })
  return { code, out: out.join("\n"), err: err.join("\n") }
}
const repo = () =>
  tree({
    "house.config.mjs": "export default { roots: ['src'], testedRoots: ['src'] }\n",
    "src/a.ts": "export const a = 1\n",
    "src/a.test.ts": "export {}\n",
    "src/b.ts": "// note\nexport const b = 1\n",
    "src/b.test.ts": "export {}\n",
  })

afterAll(() => {
  for (const root of fixtures) fs.rmSync(root, { recursive: true, force: true })
})

describe("HouseRepoCheckCli.parseArgs", () => {
  it("reads flags and values", () => {
    expect(HouseRepoCheckCli.parseArgs([])).toEqual({
      root: ".",
      config: null,
      baseline: null,
      update: false,
      grow: false,
      help: false,
    })
    expect(
      HouseRepoCheckCli.parseArgs([
        "--root",
        "web",
        "--config",
        "c.mjs",
        "--baseline",
        "b.json",
        "--update-baseline",
        "--allow-grow",
        "-h",
      ]),
    ).toEqual({
      root: "web",
      config: "c.mjs",
      baseline: "b.json",
      update: true,
      grow: true,
      help: true,
    })
  })

  it("refuses bad arguments", () => {
    expect(() => HouseRepoCheckCli.parseArgs(["--root"])).toThrow("--root needs a value")
    expect(() => HouseRepoCheckCli.parseArgs(["--root", "--help"])).toThrow("needs a value")
    expect(() => HouseRepoCheckCli.parseArgs(["--fix"])).toThrow("unknown argument: --fix")
    expect(() => HouseRepoCheckCli.parseArgs(["--allow-grow"])).toThrow(
      "--allow-grow needs --update-baseline",
    )
  })
})

describe("HouseRepoCheckCli.main", () => {
  it("prints usage on --help and exits 2 on a usage error", async () => {
    const cwd = tree({})
    expect(await run(["--help"], cwd)).toMatchObject({ code: 0, out: HouseRepoCheckCli.USAGE })
    const bad = await run(["--nope"], cwd)
    expect(bad.code).toBe(2)
    expect(bad.err).toContain("unknown argument: --nope")
  })

  it("fails on a new violation and passes once it is baselined", async () => {
    const root = repo()
    const first = await run([], root)
    expect(first.code).toBe(1)
    expect(first.err).toContain("New violations (fix them):\n  comment src/b.ts:1")
    const shrink = await run(["--update-baseline"], root)
    expect(shrink.code).toBe(1)
    expect(shrink.out).toContain("wrote 0 entries")
    expect(shrink.out).toContain("New violations (not added):\n  comment src/b.ts:1")
    const grow = await run(["--update-baseline", "--allow-grow"], root)
    expect(grow.code).toBe(0)
    expect(JSON.parse(fs.readFileSync(path.join(root, "house-baseline.json"), "utf8"))).toEqual([
      "comment src/b.ts x1",
    ])
    const clean = await run(["--root", "."], root)
    expect(clean.code).toBe(0)
    expect(clean.out).toContain("no new violations (1 in house-baseline.json)")
  })

  it("does not call a moved comment new or fixed, and migrates a line-keyed baseline", async () => {
    const root = repo()
    const file = path.join(root, "house-baseline.json")
    fs.writeFileSync(file, '["comment src/b.ts:1"]\n')
    expect((await run([], root)).code).toBe(0)
    fs.writeFileSync(path.join(root, "src/b.ts"), "export const b = 1\n\n// note\n")
    const moved = await run([], root)
    expect(moved.code).toBe(0)
    expect(moved.out).toContain("no new violations (1 in house-baseline.json)")
    const update = await run(["--update-baseline"], root)
    expect(update.code).toBe(0)
    expect(update.out).toContain("wrote 1 entries")
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(["comment src/b.ts x1"])
    fs.writeFileSync(path.join(root, "src/b.ts"), "// one\nexport const b = 1\n// two\n")
    const worse = await run([], root)
    expect(worse.code).toBe(1)
    expect(worse.err).toContain(
      "New violations (fix them):\n  comment src/b.ts x2 (lines 1, 3; the baseline allows 1)",
    )
    fs.writeFileSync(path.join(root, "src/b.ts"), "export const b = 1\n")
    const fixed = await run([], root)
    expect(fixed.code).toBe(1)
    expect(fixed.err).toContain("comment src/b.ts x1 (now 0)")
  })

  it("scopes the comment check with commentRoots and checks a tracked coverage folder", async () => {
    const root = tree({
      "house.config.mjs":
        "export default { roots: ['src'], testedRoots: ['src/core'], commentRoots: ['src/core'], skipDirs: ['node_modules'] }\n",
      "src/ui/noted.ts": "// allowed here\nexport const noted = 1\n",
      "src/core/noted.ts": "// not here\nexport const noted = 1\n",
      "src/core/noted.test.ts": "export {}\n",
      "src/core/coverage/badName.ts": "// tracked\nexport const bad = 1\n",
    })
    execFileSync("git", ["init", "-q"], { cwd: root })
    execFileSync("git", ["add", "."], { cwd: root })
    const result = await run([], root)
    expect(result.code).toBe(1)
    expect(result.err).toBe(
      [
        "New violations (fix them):",
        "  comment src/core/coverage/badName.ts:1",
        "  comment src/core/noted.ts:1",
        "  kebab src/core/coverage/badName.ts",
        "  missing-test src/core/coverage/badName.ts",
      ].join("\n"),
    )
  })

  it("asks for a fixed violation to leave the baseline, and removes it on update", async () => {
    const root = repo()
    fs.writeFileSync(path.join(root, "src/b.ts"), "export const b = 1\n")
    fs.writeFileSync(path.join(root, "custom.json"), '["comment src/b.ts:1"]\n')
    const stale = await run(["--baseline", "custom.json"], root)
    expect(stale.code).toBe(1)
    expect(stale.err).toContain("Fixed violations (run with --update-baseline")
    const update = await run(["--baseline", "custom.json", "--update-baseline"], root)
    expect(update.code).toBe(0)
    expect(fs.readFileSync(path.join(root, "custom.json"), "utf8")).toBe("[]\n")
  })

  it("uses the baseline named in the config, inside a git repository too", async () => {
    const root = tree({
      "package.json": '{ "house": { "presets": ["library"], "baseline": "ratchet.json" } }',
      "packages/core/src/a.ts": "export const a = 1\n",
      "ratchet.json": '["missing-test packages/core/src/a.ts"]\n',
    })
    execFileSync("git", ["init", "-q"], { cwd: root })
    const result = await run([], root)
    expect(result.code).toBe(0)
    expect(result.out).toContain("(1 in ratchet.json)")
  })

  it("ignores the docs-check and commit hook keys of a shared config", async () => {
    const root = tree({
      "house.config.mjs":
        "export default { roots: ['src'], docs: { roots: ['src'], baseline: 'x.json' }, commitHygiene: { blocked: ['.env'] } }\n",
      "src/a.ts": "export const a = 1\n",
      "src/a.test.ts": "export {}\n",
    })
    const result = await run([], root)
    expect(result.code).toBe(0)
    expect(result.out).toContain("no new violations (0 in house-baseline.json)")
  })

  it("exits 2 when the config or the baseline cannot be read", async () => {
    const root = tree({ "house.config.mjs": "export default { presets: ['remix'] }\n" })
    const preset = await run([], root)
    expect(preset.code).toBe(2)
    expect(preset.err).toContain('unknown preset "remix"')
    const broken = tree({ "house-baseline.json": "{}" })
    expect((await run([], broken)).code).toBe(2)
  })
})
