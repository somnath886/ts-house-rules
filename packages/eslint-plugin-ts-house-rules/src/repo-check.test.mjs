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

describe("HouseRepoCheck with the stricter options", () => {
  const tracked = tree("tracked", {
    ".gitignore": "/coverage/\n",
    "coverage/lcov-report/Bad_Name.js": "// ignored report\nexport {}\n",
    "src/a.ts": "export const a = 1\n",
    "src/a.test.ts": "export {}\n",
    "src/dev/coverage/allowlist.ts": "export const allowlist = 1\n",
    "src/dev/coverage/allowlist.test.ts": "export {}\n",
    "src/dev/coverage/badName.ts": "// a comment\nexport const bad = 1\n",
    "src/dev/coverage/Bad_Dir/x.md": "# x\n",
    "src/build/Step_One.mjs": "export const step = 1\n",
    "src/build/Step_One.test.mjs": "export {}\n",
    "src/node_modules/pkg/Bad_Name.js": "// vendored\nexport {}\n",
  })
  execFileSync("git", ["add", "."], { cwd: tracked })

  it("skips folders named like build output by default", () => {
    const loose = HouseSettings.resolve({ config: { roots: ["src", "coverage"] } })
    expect(HouseRepoCheck.files(tracked, loose)).toContain("src/dev/coverage/badName.ts")
    expect(run(tracked, loose)).toEqual([])
  })

  it("checks a tracked coverage or build folder once skipDirs is replaced", () => {
    const strict = HouseSettings.resolve({
      config: { roots: ["src", "coverage"], skipDirs: ["node_modules", "__snapshots__"] },
    })
    expect(strict.skipDirs).toEqual(["node_modules", "__snapshots__"])
    expect(run(tracked, strict)).toEqual([
      "case src/build/Step_One.test.mjs",
      "comment src/dev/coverage/badName.ts:1",
      "dir src/dev/coverage/Bad_Dir",
      "kebab src/build/Step_One.mjs",
      "kebab src/dev/coverage/badName.ts",
      "missing-test src/dev/coverage/badName.ts",
    ])
  })

  it("walks into such a folder outside git too, but never into node_modules", () => {
    const plain = tree(
      "plain-tracked",
      {
        "src/coverage/badName.ts": "export type A = 1\n",
        "src/node_modules/pkg/Bad_Name.ts": "export type A = 1\n",
      },
      false,
    )
    const strict = HouseSettings.resolve({ config: { skipDirs: [] } })
    expect(HouseRepoCheck.files(plain, strict)).toEqual(["src/coverage/badName.ts"])
    expect(run(plain, strict)).toEqual(["kebab src/coverage/badName.ts"])
    expect(HouseRepoCheck.files(plain, HouseSettings.resolve())).toEqual([])
  })

  it("scans plain comments only in the comment roots, even one outside the roots", () => {
    const config = {
      roots: ["packages", "apps", "tools", "tests"],
      testedRoots: ["packages/*/src", "tools"],
      commentRoots: ["packages/core", "apps", "vendor"],
      naming: { qualifiers: ["parity"] },
    }
    const scoped = HouseSettings.resolve({ config })
    expect(run(structure, scoped).filter((line) => line.startsWith("comment "))).toEqual([
      "comment apps/web/src/lib/noted.ts:1",
      "comment packages/core/src/plain-js.js:1",
      "comment packages/views/src/locked.ts:1",
    ])
    expect(run(structure, scoped).filter((line) => !line.startsWith("comment "))).toEqual(
      run(structure).filter((line) => !line.startsWith("comment ")),
    )
    expect(run(naming, scoped)).toEqual([...run(naming), "comment vendor/Bad_Name.ts:1"].sort())
    const none = HouseSettings.resolve({ config: { ...config, commentRoots: [] } })
    expect(run(structure, none).filter((line) => line.startsWith("comment "))).toEqual([
      "comment packages/views/src/locked.ts:1",
    ])
  })

  it("keeps the house rule lock in every root, whatever the comment roots are", () => {
    const listed = "# doc\n\n## Suppressions\n\n- `house/no-raw-html` — static\n"
    const locks = tree("locks", {
      "src/ui/plain.ts": "// a note\n// eslint-disable-next-line no-console\nexport const a = 1\n",
      "src/ui/plain.test.ts": "export {}\n",
      "src/ui/locked.ts": "// eslint-disable-next-line house/sibling-test\nexport const a = 1\n",
      "src/ui/whole.ts": "/* eslint-disable house/file-naming, no-console */\nexport const a = 1\n",
      "src/ui/whole.test.ts": "export {}\n",
      "src/ui/bare.ts": "export const a = 1\n/* eslint-disable */\nexport const b = 2\n",
      "src/ui/bare.test.ts": "export {}\n",
      "src/ui/raw.ts": "// eslint-disable-next-line house/no-raw-html\nexport const a = 1\n",
      "src/ui/raw.md": listed,
      "src/ui/raw.test.ts": "export {}\n",
      "src/ui/unlisted.ts": "// eslint-disable-next-line house/no-raw-html\nexport const a = 1\n",
      "src/ui/unlisted.test.ts": "export {}\n",
      "src/ui/block.ts": "/* eslint-disable house/no-raw-html */\nexport const a = 1\n",
      "src/ui/block.md": listed,
      "src/ui/block.test.ts": "export {}\n",
      "other/free.ts": "/* eslint-disable */\nexport const a = 1\n",
    })
    const scoped = HouseSettings.resolve({ config: { roots: ["src"], commentRoots: ["src/core"] } })
    expect(run(locks, scoped)).toEqual([
      "comment src/ui/bare.ts:2",
      "comment src/ui/block.ts:1",
      "comment src/ui/locked.ts:1",
      "comment src/ui/unlisted.ts:1",
      "comment src/ui/whole.ts:1",
      "missing-test src/ui/locked.ts",
    ])
    const open = HouseSettings.resolve({
      config: { roots: ["src"], commentRoots: [], suppressible: [] },
    })
    expect(run(locks, open).filter((line) => line.startsWith("comment "))).toEqual([
      "comment src/ui/bare.ts:2",
      "comment src/ui/block.ts:1",
      "comment src/ui/locked.ts:1",
      "comment src/ui/raw.ts:1",
      "comment src/ui/unlisted.ts:1",
      "comment src/ui/whole.ts:1",
    ])
  })

  it("locks every namespace of a prefix list, in the comment roots and outside them", () => {
    const listed =
      "# doc\n\n## Suppressions\n\n- `extra/print-safe` — static\n- `extra/closed` — no\n- `third/rule` — fine\n"
    const files = {
      "src/core/open.ts": "// eslint-disable-next-line extra/print-safe\nexport const a = 1\n",
      "src/core/closed.ts": "// eslint-disable-next-line extra/closed\nexport const a = 1\n",
      "src/core/third.ts": "// eslint-disable-next-line third/rule\nexport const a = 1\n",
      "src/core/house.ts": "// eslint-disable-next-line house/sibling-test\nexport const a = 1\n",
      "src/ui/open.ts": "// eslint-disable-next-line extra/print-safe\nexport const a = 1\n",
      "src/ui/closed.ts": "/* eslint-disable extra/closed */\nexport const a = 1\n",
      "src/ui/third.ts": "/* eslint-disable third/rule */\nexport const a = 1\n",
      "src/ui/bare.ts": "/* eslint-disable */\nexport const a = 1\n",
    }
    for (const rel of Object.keys(files)) {
      files[rel.replace(/\.ts$/, ".md")] = listed
      files[rel.replace(/\.ts$/, ".test.ts")] = "export {}\n"
    }
    const prefixes = tree("prefixes", files)
    const resolve = (config) =>
      HouseSettings.resolve({ config: { roots: ["src"], commentRoots: ["src/core"], ...config } })
    const both = { suppressionPrefix: ["house/", "extra/"] }
    const open = { suppressible: ["house/no-raw-html", "extra/print-safe"] }
    expect(run(prefixes, resolve({ ...both, ...open }))).toEqual([
      "comment src/core/closed.ts:1",
      "comment src/core/house.ts:1",
      "comment src/ui/bare.ts:1",
      "comment src/ui/closed.ts:1",
    ])
    expect(run(prefixes, resolve(both))).toEqual([
      "comment src/core/closed.ts:1",
      "comment src/core/house.ts:1",
      "comment src/core/open.ts:1",
      "comment src/ui/bare.ts:1",
      "comment src/ui/closed.ts:1",
      "comment src/ui/open.ts:1",
    ])
    expect(run(prefixes, resolve({}))).toEqual([
      "comment src/core/house.ts:1",
      "comment src/ui/bare.ts:1",
    ])
    expect(run(prefixes, resolve({ suppressionPrefix: [] }))).toEqual([
      "comment src/core/house.ts:1",
    ])
  })

  it("makes a qualified test an orphan in the listed and exact modes", () => {
    const orphans = (orphanTests) =>
      run(
        structure,
        HouseSettings.resolve({
          config: {
            roots: ["packages"],
            testedRoots: ["packages/ui/src"],
            commentRoots: [],
            naming: { qualifiers: ["parity"] },
            orphanTests,
          },
        }),
      ).filter((line) => line.startsWith("orphan-test "))
    expect(orphans("free")).toEqual([
      "orphan-test packages/ui/src/Ghost.load.test.tsx",
      "orphan-test packages/ui/src/Ghost.parity.test.tsx",
      "orphan-test packages/ui/src/Ghost.test.tsx",
    ])
    expect(orphans("listed")).toEqual([
      "orphan-test packages/ui/src/Ghost.load.test.tsx",
      "orphan-test packages/ui/src/Ghost.parity.test.tsx",
      "orphan-test packages/ui/src/Ghost.test.tsx",
      "orphan-test packages/ui/src/Shell.load.test.tsx",
      "orphan-test packages/ui/src/Shell.tz.parity.test.tsx",
    ])
    expect(orphans("exact")).toEqual([
      "orphan-test packages/ui/src/Ghost.load.test.tsx",
      "orphan-test packages/ui/src/Ghost.parity.test.tsx",
      "orphan-test packages/ui/src/Ghost.test.tsx",
      "orphan-test packages/ui/src/Shell.load.test.tsx",
      "orphan-test packages/ui/src/Shell.parity.test.tsx",
      "orphan-test packages/ui/src/Shell.tz.parity.test.tsx",
    ])
  })

  it("honours a listed suppression of a suppressible house rule, and locks it again on request", () => {
    const raw = tree("raw", {
      "src/Raw.tsx":
        "export const Raw = () => (\n  // eslint-disable-next-line house/no-raw-html\n  <div dangerouslySetInnerHTML={{ __html: '<b>static</b>' }} />\n)\n",
      "src/Raw.md": "# Raw.tsx\n\n## Suppressions\n\n- `house/no-raw-html` — static\n",
      "src/Raw.test.tsx": "export {}\n",
      "src/Bare.tsx":
        "export const Bare = () => (\n  // eslint-disable-next-line house/no-raw-html\n  <div dangerouslySetInnerHTML={{ __html: '<b>static</b>' }} />\n)\n",
      "src/Bare.test.tsx": "export {}\n",
    })
    expect(run(raw, HouseSettings.resolve())).toEqual(["comment src/Bare.tsx:2"])
    expect(run(raw, HouseSettings.resolve({ config: { suppressible: [] } }))).toEqual([
      "comment src/Bare.tsx:2",
      "comment src/Raw.tsx:2",
    ])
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

  it("strips only listed qualifiers, or none, in the stricter orphan modes", () => {
    const ui = path.join(structure, "packages/ui/src")
    const mode = (orphanTests) =>
      HouseSettings.resolve({
        config: { naming: { qualifiers: ["parity", "harness"] }, orphanTests },
      })
    const listed = mode("listed")
    expect(HouseRepoCheck.sourceNamed(ui, "Shell")).toBe(true)
    expect(HouseRepoCheck.sourceNamed(ui, "Shell.parity")).toBe(false)
    expect(HouseRepoCheck.listedNames("Shell.harness.parity", listed)).toEqual([
      "Shell.harness.parity",
      "Shell.harness",
      "Shell",
    ])
    expect(HouseRepoCheck.listedNames("Shell.load", listed)).toEqual(["Shell.load"])
    expect(HouseRepoCheck.listedNames("Shell.parity", HouseSettings.resolve())).toEqual([
      "Shell.parity",
    ])
    expect(HouseRepoCheck.testHasSource(ui, "Shell", listed)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.parity", listed)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.harness.parity", listed)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.load", listed)).toBe(false)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.tz.parity", listed)).toBe(false)
    const exact = mode("exact")
    expect(HouseRepoCheck.testHasSource(ui, "Shell", exact)).toBe(true)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.parity", exact)).toBe(false)
    expect(HouseRepoCheck.testHasSource(ui, "Shell.load", exact)).toBe(false)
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
