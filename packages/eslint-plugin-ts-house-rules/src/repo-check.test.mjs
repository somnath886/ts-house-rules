import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { HouseBaseline } from "./baseline.mjs"
import { HouseConfigLoader } from "./config-loader.mjs"
import { HouseParser } from "./parser.mjs"
import { HousePresets } from "./presets.mjs"
import { HouseRepoCheck } from "./repo-check.mjs"
import { HouseSettings } from "./settings.mjs"

const parse = await HouseParser.create()
const fixtures = []
const tree = (name, files, git = true) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `house-${name}-`)))
  fixtures.push(root)
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), text)
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: root })
  return root
}
const settings = HouseSettings.resolve({
  config: {
    roots: ["packages", "apps", "tools", "tests"],
    testedRoots: ["packages/*/src", "tools"],
    privateDirs: ["tools/local"],
    naming: { qualifiers: ["parity"] },
  },
})
const run = (root, using = settings) =>
  HouseRepoCheck.violations(root, HouseRepoCheck.files(root, using), parse, using)

afterAll(() => {
  for (const root of fixtures) fs.rmSync(root, { recursive: true, force: true })
})

const naming = tree("naming", {
  ".gitignore": "/tools/local/\n",
  "packages/ui/src/home/Card.tsx": "export const Card = () => <b />\n",
  "packages/ui/src/home/Card.md": "# Card.tsx\n",
  "packages/ui/src/home/Card.test.tsx": "export {}\n",
  "packages/ui/src/home/form.tsx": "export const Form = () => <form />\n",
  "packages/ui/src/home/form.test.tsx": "export {}\n",
  "packages/ui/src/OrderHistory/Shell.tsx": "export const Shell = () => null\n",
  "packages/ui/src/OrderHistory/Shell.test.tsx": "export {}\n",
  "packages/ui/src/OrderHistory/Body.tsx": "export const Body = () => null\n",
  "packages/ui/src/OrderHistory/Body.test.tsx": "export {}\n",
  "packages/ui/src/header/index.tsx": "export const Header = () => <header />\n",
  "packages/ui/src/header/index.test.tsx": "export {}\n",
  "packages/ui/src/header/__snapshots__/Weird_Name.test.tsx.snap": "",
  "packages/core/src/hooks/useThing.ts": "export type Thing = 1\n",
  "packages/core/src/hooks/use_x.md": "# x\n",
  "apps/web/src/lib/broken.ts": "export const = \n",
  "tests/fixtures/sample.frames.json": "{}\n",
  "tools/local/My_Script.mjs": "// private\nexport {}\n",
  "public/Logo.svg": "",
  "vendor/Bad_Name.ts": "// outside the roots\nexport {}\n",
  "packages/api/dist/Bad_Name.js": "// build output\nexport {}\n",
})

const suppressionDoc = "# s\n\n## Suppressions\n\n- `no-console`\n- `@ts-expect-error`\n"

const structure = tree("structure", {
  "packages/core/src/complete.ts": "export const complete = 1\n",
  "packages/core/src/complete.test.ts": "export {}\n",
  "packages/core/src/types.ts": "export type A = 1\nexport interface B { b: 1 }\n",
  "packages/api/src/no-test.ts": "export const noTest = 1\n",
  "packages/ui/src/Ghost.test.tsx": "export {}\n",
  "packages/ui/src/Shell.parity.test.tsx": "export {}\n",
  "packages/ui/src/Ghost.parity.test.tsx": "export {}\n",
  "packages/ui/src/Shell.load.test.tsx": "export {}\n",
  "packages/ui/src/Shell.tz.parity.test.tsx": "export {}\n",
  "packages/ui/src/Ghost.load.test.tsx": "export {}\n",
  "packages/ui/src/__snapshots__/Shell.test.tsx.snap": "// snapshot files are skipped\n",
  "packages/ui/src/Shell.tsx":
    "export const Shell = () => (\n  <div>\n    {/* jsx */}\n    http://text // text\n  </div>\n)\n",
  "packages/ui/src/Shell.test.tsx": "// a test comment\nexport {}\n",
  "packages/views/src/suppressed.ts":
    "// eslint-disable-next-line no-console\nconsole.log(1)\n// @ts-expect-error reason\nexport const n: number = 'x'\n",
  "packages/views/src/suppressed.md": suppressionDoc,
  "packages/views/src/suppressed.test.ts": "export {}\n",
  "packages/views/src/unlisted.ts": "// eslint-disable-next-line no-alert\nexport const u = 1\n",
  "packages/views/src/unlisted.md": suppressionDoc,
  "packages/views/src/unlisted.test.ts": "export {}\n",
  "packages/views/src/locked.ts":
    "// eslint-disable-next-line house/no-comments\nexport const l = 1\n",
  "packages/views/src/locked.md": "# l\n\n## Suppressions\n\n- `house/no-comments`\n",
  "packages/views/src/locked.test.ts": "export {}\n",
  "packages/core/src/plain-js.js": "// js comment\nexport const plainJs = 1\n",
  "packages/core/src/plain-js.test.js": "export {}\n",
  "packages/core/src/loader.mts": "export const loader = 1\n",
  "packages/core/src/loader.test.mts": "export {}\n",
  "packages/ui/src/Widget.jsx": "export const Widget = () => <b>{/* w */}</b>\n",
  "packages/ui/src/Widget.test.tsx": "export {}\n",
  "packages/core/src/env.d.ts": "// declarations are not checked for comments\nexport {}\n",
  "tools/tool.mjs": "#!/usr/bin/env node\nexport const tool = 1\n",
  "tools/tool.test.mjs": "export {}\n",
  "tools/untested.mjs": "export const untested = 1\n",
  "apps/web/src/lib/untested.ts": "export const untested = 1\n",
  "apps/web/src/lib/noted.ts": "// apps carry no comments either\nexport const noted = 1\n",
  "tests/setup/env.ts": "/* setup */\nprocess.env.TZ = 'UTC'\n",
  "tests/unit/env.test.ts": "export {}\n",
})

describe("HouseRepoCheck on fixtures", () => {
  it("lists tracked and untracked files but never ignored ones", () => {
    execFileSync("git", ["add", "packages/ui/src/home/Card.tsx"], { cwd: naming })
    const files = HouseRepoCheck.files(naming, settings)
    expect(HouseRepoCheck.isGit(naming)).toBe(true)
    expect(files).toContain("packages/ui/src/home/Card.tsx")
    expect(files).toContain("packages/core/src/hooks/useThing.ts")
    expect(files.some((file) => file.startsWith("tools/local/"))).toBe(false)
  })

  it("reports every naming kind once, and skips snapshots, build output and other roots", () => {
    expect(run(naming)).toEqual([
      "case packages/core/src/hooks/use_x.md",
      "dir packages/ui/src/OrderHistory",
      "index packages/ui/src/header/index.tsx",
      "kebab packages/core/src/hooks/useThing.ts",
      "parse apps/web/src/lib/broken.ts",
      "pascal packages/ui/src/home/form.tsx",
    ])
  })

  it("reports orphan and missing tests in the tested roots and comments in every root", () => {
    expect(run(structure)).toEqual([
      "comment apps/web/src/lib/noted.ts:1",
      "comment packages/core/src/plain-js.js:1",
      "comment packages/ui/src/Shell.test.tsx:1",
      "comment packages/ui/src/Shell.tsx:3",
      "comment packages/ui/src/Widget.jsx:1",
      "comment packages/views/src/locked.ts:1",
      "comment packages/views/src/unlisted.ts:1",
      "comment tests/setup/env.ts:1",
      "comment tools/tool.mjs:1",
      "missing-test packages/api/src/no-test.ts",
      "missing-test tools/untested.mjs",
      "orphan-test packages/ui/src/Ghost.load.test.tsx",
      "orphan-test packages/ui/src/Ghost.parity.test.tsx",
      "orphan-test packages/ui/src/Ghost.test.tsx",
    ])
  })

  it("walks the file system outside git, skipping node_modules and skipped folders", () => {
    const plain = tree(
      "plain",
      {
        "src/a.ts": "export const a = 1\n",
        "src/a.test.ts": "export {}\n",
        "src/node_modules/x/Bad_Name.ts": "",
        "src/dist/Bad_Name.ts": "",
        "lib/helpers.ts": "export type A = 1\n",
        "lib/server/db.ts": "export type Db = 1\n",
      },
      false,
    )
    const next = HouseSettings.resolve({
      layers: HousePresets.layersFor(["next"]),
      config: { roots: ["src", "lib"] },
    })
    expect(HouseRepoCheck.isGit(path.join(os.tmpdir(), "house-missing-dir"))).toBe(false)
    expect(HouseRepoCheck.files(plain, next)).toEqual([
      "lib/helpers.ts",
      "lib/server/db.ts",
      "src/a.test.ts",
      "src/a.ts",
    ])
    expect(run(plain, next)).toEqual(["lib-layout lib/helpers.ts"])
  })
})

describe("HouseRepoCheck helpers", () => {
  it("reports each bad directory as a path prefix", () => {
    expect(HouseRepoCheck.badDirPaths("packages/ui/src/Order_X/Deep_Dir/a.ts", settings)).toEqual([
      "packages/ui/src/Order_X",
      "packages/ui/src/Order_X/Deep_Dir",
    ])
  })

  it("finds comments, a shebang included, but not look-alikes in strings, regexes, templates or JSX text", () => {
    const source = [
      "#!/usr/bin/env node",
      "/** doc */",
      "export const a = 1 // trailing",
      "const re = /\\/\\/x/g",
      "const s = '// no' + `/* no ${a /* inner */} */`",
      "export const C = () => <a>http://x // text</a>",
      "/* eof */",
    ].join("\n")
    expect(HouseRepoCheck.comments(source, parse(source, "/x/x.tsx"))).toEqual([
      { line: 1, body: "#!/usr/bin/env node" },
      { line: 2, body: "* doc " },
      { line: 3, body: " trailing" },
      { line: 5, body: " inner " },
      { line: 7, body: " eof " },
    ])
    expect(HouseRepoCheck.comments("#!x\n", { comments: [] })).toEqual([{ line: 1, body: "#!x" }])
    expect(HouseRepoCheck.comments("export {}", { body: [] })).toEqual([])
  })

  it("checks for a same-base source in a directory", () => {
    const ui = path.join(structure, "packages/ui/src")
    const core = path.join(structure, "packages/core/src")
    expect(HouseRepoCheck.hasSource(core, "complete", settings)).toBe(true)
    expect(HouseRepoCheck.hasSource(ui, "Ghost", settings)).toBe(false)
    expect(HouseRepoCheck.hasSource(ui, "Shell.parity", settings)).toBe(true)
    expect(HouseRepoCheck.hasSource(ui, "Ghost.parity", settings)).toBe(false)
    expect(HouseRepoCheck.hasSource(ui, "Shell.load", settings)).toBe(false)
  })

  it("lets a test carry one kebab qualifier after an optional configured qualifier", () => {
    const ui = path.join(structure, "packages/ui/src")
    expect(HouseRepoCheck.testHasSource(ui, "Shell", settings)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.load", settings)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.tz.parity", settings)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.a.b", settings)).toBe(false)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.Load", settings)).toBe(false)
    expect(HouseRepoCheck.testHasSource(ui, "Ghost.load", settings)).toBe(false)
    const plain = HouseSettings.resolve()
    expect(HouseRepoCheck.qualifierPattern(plain)).toBeNull()
    expect(HouseRepoCheck.testHasSource(ui, "Shell.load", plain)).toBe(true)
    expect(HouseRepoCheck.hasSource(ui, "Shell", plain)).toBe(true)
  })

  it("adds the index and lib layout findings", () => {
    const program = parse("export const a = 1", "/x/index.ts")
    expect(HouseRepoCheck.naming("src/index.ts", program, settings)).toEqual(["index src/index.ts"])
    expect(HouseRepoCheck.layout("lib/x.ts", settings)).toEqual([])
  })
})

describe("HouseRepoCheck on this package", () => {
  it("matches its baseline: no new violations, and fixed ones leave the baseline", async () => {
    const root = path.resolve(import.meta.dirname, "..")
    const { config } = await HouseConfigLoader.load(root)
    const own = HouseSettings.resolve({ layers: HousePresets.layersFor(config.presets), config })
    const actual = run(root, own)
    const baseline = HouseBaseline.read(path.join(root, HouseBaseline.FILE))
    expect(HouseBaseline.compare(actual, baseline)).toEqual({ added: [], fixed: [] })
  }, 60_000)
})
