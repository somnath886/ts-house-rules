import { execFileSync } from "node:child_process"
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ReleasePackages } from "./release-packages.mjs"

const [installer, plugin, docs] = ReleasePackages.PUBLISHED
const scratch = []

function temp() {
  const dir = mkdtempSync(join(tmpdir(), "release-packages-"))
  scratch.push(dir)
  return dir
}

function tree(dir, base = dir) {
  const files = new Map()
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) for (const [path, text] of tree(full, base)) files.set(path, text)
    else if (entry.isSymbolicLink()) files.set(relative(base, full), readlinkSync(full))
    else files.set(relative(base, full), readFileSync(full, "utf8"))
  }
  return files
}

function project(name) {
  const dir = join(temp(), name)
  mkdirSync(join(dir, "app"), { recursive: true })
  const dependencies = { next: "16.0.0", react: "19.0.0", zod: "4.0.0" }
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "sample", dependencies }))
  writeFileSync(join(dir, "components.json"), "{}")
  return dir
}

function install(bin, dir) {
  const args = ["install", "--dir", dir, "--stacks", "next,shadcn", "--overwrite"]
  return execFileSync(process.execPath, [bin, ...args, "--with", "result,api-client"], {
    encoding: "utf8",
  })
}

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("ReleasePackages.versions", () => {
  it("records one version in every manifest, the plugin meta and the changelog", () => {
    const versions = ReleasePackages.versions()
    expect([...versions.keys()]).toEqual([
      ...ReleasePackages.VERSIONED,
      ReleasePackages.PLUGIN_META,
      ReleasePackages.CHANGELOG,
    ])
    expect([...new Set(versions.values())]).toEqual(["1.0.0"])
  })
})

describe("ReleasePackages.tarball and targets", () => {
  it("names the tarball the way npm pack does", () => {
    expect(ReleasePackages.tarball({ name: "@scope/name", version: "1.2.3" })).toBe(
      "scope-name-1.2.3.tgz",
    )
    expect(ReleasePackages.tarball({ name: "plain", version: "0.1.0" })).toBe("plain-0.1.0.tgz")
  })
  it("lists the files bin, exports and main point at", () => {
    expect(
      ReleasePackages.targets({
        main: "./src/index.mjs",
        bin: { tool: "./bin/tool.mjs" },
        exports: { ".": "./src/index.mjs", "./cli": { import: "./src/cli.mjs" } },
      }),
    ).toEqual(["bin/tool.mjs", "src/cli.mjs", "src/index.mjs"])
    expect(ReleasePackages.targets({})).toEqual([])
  })
})

describe("ReleasePackages.manifestProblems", () => {
  it("accepts the three published manifests", () => {
    for (const spec of ReleasePackages.PUBLISHED) {
      expect(ReleasePackages.manifestProblems(spec, ReleasePackages.manifest(spec))).toEqual([])
    }
  })
  it("names everything a manifest lacks", () => {
    expect(ReleasePackages.manifestProblems(plugin, { name: "other", private: true })).toEqual([
      "name is other, expected eslint-plugin-ts-house-rules",
      "private: true cannot be published",
      "publishConfig.access is not public",
      "no license",
      "no repository.url",
      "no engines.node",
      "no files list",
      "no bin, exports or main",
    ])
  })
})

describe("ReleasePackages.fileProblems", () => {
  const pkg = { bin: { "house-docs": "./src/house-docs.mjs" }, main: "./src/index.mjs" }
  const good = [
    "LICENSE",
    "README.md",
    "package.json",
    "src/cli.md",
    "src/cli.mjs",
    "src/house-docs.mjs",
    "src/index.mjs",
    "src/site/index.mjs",
    "src/site/site-build.md",
    "src/site/site-build.mjs",
  ]

  it("accepts the expected list", () => {
    expect(ReleasePackages.fileProblems(docs, pkg, good)).toEqual([])
  })
  it("reports a missing file, a test, a config, a dotfile and anything outside the layout", () => {
    const files = [
      ...good.filter((file) => file !== "src/house-docs.mjs"),
      "src/cli.test.mjs",
      "src/site/site-build.test.mjs",
      "house.config.mjs",
      "node_modules/x/index.js",
      "src/.cache",
      "src/deep/more.mjs",
      "src/site/deep/more.mjs",
    ]
    expect(ReleasePackages.fileProblems(docs, pkg, files)).toEqual([
      "missing src/house-docs.mjs",
      "missing src/house-docs.mjs",
      "test src/cli.test.mjs",
      "test src/site/site-build.test.mjs",
      "unexpected house.config.mjs",
      "forbidden house.config.mjs",
      "unexpected node_modules/x/index.js",
      "forbidden node_modules/x/index.js",
      "unexpected src/.cache",
      "forbidden src/.cache",
      "unexpected src/deep/more.mjs",
      "unexpected src/site/deep/more.mjs",
    ])
  })
  it("lets the installer carry the kit tests it copies, but not its own", () => {
    const files = ReleasePackages.packed(installer)
    const root = ReleasePackages.manifest(installer)
    expect(ReleasePackages.fileProblems(installer, root, files)).toEqual([])
    expect(files).toContain("packages/kits/src/result.test.ts")
    expect(
      ReleasePackages.fileProblems(installer, root, [
        ...files,
        "packages/installer/src/cli.test.mjs",
      ]),
    ).toEqual(["test packages/installer/src/cli.test.mjs"])
  })
})

describe("ReleasePackages.packed and problems", () => {
  it(
    "packs each published package with nothing missing and nothing extra",
    { timeout: 60000 },
    () => {
      for (const spec of ReleasePackages.PUBLISHED) {
        expect(ReleasePackages.problems(spec), spec.name).toEqual([])
      }
    },
  )
  it("packs no test and no config of the two check packages", { timeout: 60000 }, () => {
    for (const spec of [plugin, docs]) {
      const files = ReleasePackages.packed(spec)
      expect(files.filter((file) => ReleasePackages.TESTS.test(file))).toEqual([])
      expect(files.filter((file) => /node_modules|\.config\.|baseline\.json/.test(file))).toEqual(
        [],
      )
      expect(files.every((file) => !file.startsWith("..") && !file.startsWith("/"))).toBe(true)
    }
  })
  it("ships every skill, rule and kit file the installer reads", { timeout: 60000 }, () => {
    const files = new Set(ReleasePackages.packed(installer))
    const expected = execFileSync(
      "git",
      [
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "plugins/ts-house-rules/skills",
        "plugins/ts-house-rules/rules",
        "packages/kits/src",
      ],
      { cwd: ReleasePackages.ROOT, encoding: "utf8" },
    )
      .split("\n")
      .filter((file) => file.length > 0)
    expect(expected.length).toBeGreaterThan(40)
    expect(expected.filter((file) => !files.has(file))).toEqual([])
  })
})

describe("ReleasePackages.pack and unpack", () => {
  it(
    "installs the same files from the packed tarball as from the repository",
    { timeout: 60000 },
    () => {
      const out = temp()
      const tarball = ReleasePackages.pack(installer, join(out, "tarballs"))
      expect(tarball).toBe(join(out, "tarballs", "ts-house-rules-1.0.0.tgz"))
      const unpacked = ReleasePackages.unpack(tarball, join(out, "unpacked"))
      const bin = ReleasePackages.manifest(installer).bin["ts-house-rules"]
      const local = project("local")
      const packed = project("packed")
      install(join(ReleasePackages.ROOT, bin), local)
      install(join(unpacked, bin), packed)
      const files = tree(local)
      expect(files.size).toBeGreaterThan(40)
      expect([...files.keys()]).toContain(".agents/skills/setup/SKILL.md")
      expect(files.get(".claude/skills/setup")).toBe("../../.agents/skills/setup")
      expect([...files.keys()].filter((path) => path.startsWith(".claude/agents/"))).toEqual([])
      expect([...files.keys()]).toContain("lib/shared/result.ts")
      expect(tree(packed)).toEqual(files)
    },
  )
})
