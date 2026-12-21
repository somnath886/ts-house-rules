import { execFileSync } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallCli } from "./cli.mjs"
import { InstallManifest } from "./install-manifest.mjs"

let source
let project
let lines
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const run = async (argv, ask = null) => {
  lines = []
  return InstallCli.run([...argv, "--source", source], {
    cwd: project,
    log: (line) => lines.push(line),
    error: (line) => lines.push(`error: ${line}`),
    ask,
  })
}
const scripted =
  (...answers) =>
  async () =>
    answers.shift()

beforeEach(() => {
  source = mkdtempSync(join(tmpdir(), "install-cli-src-"))
  project = mkdtempSync(join(tmpdir(), "install-cli-dst-"))
  put(source, ".claude-plugin/plugin.json", JSON.stringify({ version: "9.9.9" }))
  for (const name of ["core", "security", "next", "vite", "shadcn", "library"]) {
    put(source, `rules/house-${name}.md`, name)
  }
  put(source, "skills/one/SKILL.md", "one")
  put(source, "scripts/commit-hygiene.mjs", "hook")
  put(project, "package.json", JSON.stringify({ dependencies: { next: "16.0.0" } }))
})
afterEach(() => {
  rmSync(source, { recursive: true, force: true })
  rmSync(project, { recursive: true, force: true })
})

describe("InstallCli gitignore check", () => {
  it("names the ignored files and the lines to add, in a dry run and an install", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    put(project, ".gitignore", "/.agents/*\n!/.agents/rules/\n!/.agents/skills/\n")
    expect(await run(["install", "--stacks", "", "--dry-run"])).toBe(0)
    expect(lines).toContain("  !/.agents/ts-house-rules.json")
    expect(lines).not.toContain("  !/.agents/hooks/")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(
      lines
        .filter((line) => line.includes("gitignored"))
        .map((line) => line.trim().split(/\s+/)[1]),
    ).toEqual([".agents/ts-house-rules.json"])
    expect(lines.filter((line) => line.startsWith("  !/"))).toEqual([
      "  !/.agents/ts-house-rules.json",
    ])
    expect(lines.at(-2)).toMatch(/^Next: fix \.gitignore as shown above/)
    expect(lines.at(-1)).toBe(
      "warning: git ignores 1 installed file(s): fix the ignores listed above, or rerun with " +
        "--apply-ignores (it edits .gitignore and .prettierignore, never an ESLint config)",
    )
    expect(readFileSync(join(project, ".gitignore"), "utf8")).toBe(
      "/.agents/*\n!/.agents/rules/\n!/.agents/skills/\n",
    )
  })
  it("says nothing when the install is committable", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.some((line) => line.includes("gitignored"))).toBe(false)
    expect(lines.at(-1)).toMatch(/^Next: commit \.agents\//)
  })
})

describe("InstallCli lint and format ignores", () => {
  it("asks for ESLint and Prettier ignores of .agents when they are missing", async () => {
    put(
      project,
      "package.json",
      JSON.stringify({ devDependencies: { next: "16.0.0", prettier: "3" } }),
    )
    put(project, "eslint.config.mjs", "export default []\n")
    expect(await run(["install", "--stacks", "", "--dry-run"])).toBe(0)
    expect(lines).toContain(
      '  eslint.config.mjs: add ".agents/**" to its ignores, for example globalIgnores([".agents/**"])',
    )
    expect(lines).toContain("  .prettierignore: add the line .agents/")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.at(-2)).toMatch(/^Next: fix the lint and format ignores as shown above/)
    expect(lines.at(-1)).toMatch(/^warning: ESLint and Prettier would process \.agents\/: fix/)
    expect(readFileSync(join(project, "eslint.config.mjs"), "utf8")).toBe("export default []\n")
    expect(existsSync(join(project, ".prettierignore"))).toBe(false)
  })
  it("says nothing once both ignore .agents", async () => {
    put(
      project,
      "package.json",
      JSON.stringify({ devDependencies: { next: "16.0.0", prettier: "3" } }),
    )
    put(project, "eslint.config.mjs", 'export default [{ ignores: [".agents/**"] }]\n')
    put(project, ".prettierignore", ".agents/\n")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.some((line) => line.includes("add these ignores"))).toBe(false)
    expect(lines.at(-1)).toMatch(/^Next: commit \.agents\//)
  })
})

describe("InstallCli project root check", () => {
  it("refuses the home folder, the filesystem root and a folder that is not a project", async () => {
    const home = mkdtempSync(join(tmpdir(), "install-cli-home-"))
    const saved = process.env.HOME
    try {
      process.env.HOME = home
      put(home, "package.json", "{}")
      expect(InstallCli.projectProblem(home)).toMatch(/home folder/)
      expect(await run(["install", "--dir", home, "--stacks", ""])).toBe(1)
      expect(lines.at(-1)).toMatch(/^error: refusing to install into your home folder/)
      expect(existsSync(join(home, ".agents"))).toBe(false)
    } finally {
      process.env.HOME = saved
      rmSync(home, { recursive: true, force: true })
    }
    expect(InstallCli.projectProblem("/")).toMatch(/filesystem root/)
    const loose = join(project, "src")
    mkdirSync(loose)
    expect(await run(["install", "--dir", "src", "--stacks", "", "--dry-run"])).toBe(1)
    expect(lines.at(-1)).toMatch(/no package\.json and no \.git/)
    expect(existsSync(join(loose, ".agents"))).toBe(false)
  })
  it("accepts a folder with a package.json or a .git", () => {
    expect(InstallCli.projectProblem(project)).toBeNull()
    const repo = join(project, "repo")
    mkdirSync(join(repo, ".git"), { recursive: true })
    expect(InstallCli.projectProblem(repo)).toBeNull()
  })
})

describe("InstallCli.isMain", () => {
  it("is true for the entry script, through a symlink too, and false otherwise", () => {
    const self = fileURLToPath(new URL("./cli.mjs", import.meta.url))
    const url = new URL("./cli.mjs", import.meta.url).href
    const link = join(project, "link.mjs")
    symlinkSync(self, link)
    expect(InstallCli.isMain(url, self)).toBe(true)
    expect(InstallCli.isMain(url, link)).toBe(true)
    expect(InstallCli.isMain(url, join(project, "missing.mjs"))).toBe(false)
    expect(InstallCli.isMain(url, undefined)).toBe(false)
  })
  it("installs when src/cli.mjs is run directly, as the docs show", () => {
    const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url))
    const output = execFileSync(
      process.execPath,
      [cli, "install", "--dir", project, "--stacks", "", "--source", source],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    )
    expect(output).toMatch(/^done: /m)
    expect(existsSync(join(project, ".agents/rules/house-core.md"))).toBe(true)
  })
})

describe("InstallCli kits", () => {
  let kits
  beforeEach(() => {
    kits = mkdtempSync(join(tmpdir(), "install-cli-kits-"))
    put(kits, "result.ts", "export class Result {}\n")
    put(kits, "result.md", "# result.ts\n")
    put(kits, "api/base.ts", 'import { Result } from "../result"\nexport class B {}\n')
    put(kits, "api/axios-api-transport.ts", 'import axios from "axios"\n')
  })
  afterEach(() => rmSync(kits, { recursive: true, force: true }))
  const withKits = (argv) => run([...argv, "--kits-source", kits])
  const manifest = () => InstallManifest.read(join(project, ".agents"))

  it("copies nothing until asked", async () => {
    expect(await withKits(["install", "--stacks", ""])).toBe(0)
    expect(existsSync(join(project, "lib"))).toBe(false)
    expect(manifest().kits).toBeNull()
  })
  it("--with copies the kits into the Next layout, records them and updates them later", async () => {
    expect(await withKits(["install", "--with", "api-client", "--dry-run"])).toBe(0)
    expect(lines).toContain("  new            lib/client/api/base.ts")
    expect(existsSync(join(project, "lib"))).toBe(false)
    expect(await withKits(["install", "--with", "api-client"])).toBe(0)
    expect(readFileSync(join(project, "lib/client/api/base.ts"), "utf8")).toContain(
      'from "@/lib/shared/result"',
    )
    expect(existsSync(join(project, "lib/shared/result.ts"))).toBe(true)
    expect(existsSync(join(project, "lib/client/api/axios-api-transport.ts"))).toBe(false)
    expect(lines.some((line) => line.includes("the kits import zod"))).toBe(true)
    expect(manifest().kits).toEqual(["result", "api-client"])
    expect(Object.keys(manifest().kitFiles).sort()).toEqual([
      "lib/client/api/base.ts",
      "lib/shared/result.md",
      "lib/shared/result.ts",
    ])
    put(kits, "result.ts", "export class Result { v2 = 1 }\n")
    expect(await withKits(["install"])).toBe(0)
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toContain("v2")
  })
  it("treats a kit file the project changed as a conflict and backs it up on overwrite", async () => {
    expect(await withKits(["install", "--with", "result"])).toBe(0)
    put(project, "lib/shared/result.ts", "mine\n")
    put(kits, "result.ts", "export class Result { v2 = 1 }\n")
    expect(await withKits(["install"])).toBe(1)
    expect(lines.at(-1)).toMatch(/Nothing written/)
    expect(await withKits(["install", "--keep"])).toBe(0)
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toBe("mine\n")
    expect(await withKits(["install", "--overwrite"])).toBe(0)
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toBe("mine\n")
    put(kits, "result.ts", "export class Result { v3 = 1 }\n")
    expect(await withKits(["install", "--overwrite"])).toBe(0)
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toContain("v3")
    expect(
      readFileSync(
        join(project, ".agents/ts-house-rules-backup/kits/lib/shared/result.ts"),
        "utf8",
      ),
    ).toBe("mine\n")
  })
  it("treats a kit file the project only reformatted as unchanged, and updates it with a backup", async () => {
    put(kits, "result.ts", 'export const make = (x) => ({\n  a: x,\n  b: "y",\n})\n')
    expect(await withKits(["install", "--with", "result"])).toBe(0)
    const reformatted = "export const make = x => ({ a: x, b: 'y' });\n"
    put(project, "lib/shared/result.ts", reformatted)
    expect(await withKits(["install"])).toBe(0)
    expect(lines.some((line) => line.includes("lib/shared/result.ts"))).toBe(false)
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toBe(reformatted)
    put(kits, "result.ts", 'export const make = (x) => ({\n  a: x,\n  b: "z",\n})\n')
    expect(await withKits(["install"])).toBe(0)
    expect(lines).toContain("  update         lib/shared/result.ts")
    expect(readFileSync(join(project, "lib/shared/result.ts"), "utf8")).toContain('"z"')
    expect(
      readFileSync(
        join(project, ".agents/ts-house-rules-backup/kits/lib/shared/result.ts"),
        "utf8",
      ),
    ).toBe(reformatted)
  })
  it("never deletes kit files when a kit is dropped", async () => {
    expect(await withKits(["install", "--with", "api-client"])).toBe(0)
    expect(await withKits(["install", "--with", "none"])).toBe(0)
    expect(existsSync(join(project, "lib/client/api/base.ts"))).toBe(true)
    expect(lines.some((line) => line.includes("left (yours, no longer shipped)"))).toBe(true)
    expect(manifest().kits).toBeNull()
  })
  it("adds the axios transport for an axios project, and asks for --kits-dir in a workspace", async () => {
    put(
      project,
      "package.json",
      JSON.stringify({ dependencies: { next: "16", axios: "1", zod: "4" } }),
    )
    expect(await withKits(["install", "--with", "api-client"])).toBe(0)
    expect(existsSync(join(project, "lib/client/api/axios-api-transport.ts"))).toBe(true)
    expect(lines.some((line) => line.includes("the kits import"))).toBe(false)
    const ws = mkdtempSync(join(tmpdir(), "install-cli-ws-"))
    try {
      put(ws, "package.json", JSON.stringify({ private: true, workspaces: ["apps/*"] }))
      put(ws, "apps/web/package.json", JSON.stringify({ devDependencies: { vite: "7" } }))
      expect(await withKits(["install", "--dir", ws, "--stacks", "", "--with", "result"])).toBe(1)
      expect(lines.at(-1)).toMatch(/--kits-dir/)
      expect(
        await withKits([
          "install",
          "--dir",
          ws,
          "--stacks",
          "",
          "--with",
          "result",
          "--kits-dir",
          "apps/web",
        ]),
      ).toBe(0)
      expect(existsSync(join(ws, "apps/web/src/shared/result.ts"))).toBe(true)
      expect(InstallManifest.read(join(ws, ".agents")).kitsDir).toBe("apps/web")
    } finally {
      rmSync(ws, { recursive: true, force: true })
    }
  })
  it("ignores a tampered kit entry that is not a kit path", async () => {
    expect(await withKits(["install", "--with", "result"])).toBe(0)
    const file = join(project, ".agents", InstallManifest.FILE)
    const data = JSON.parse(readFileSync(file, "utf8"))
    data.kitFiles["CLAUDE.md"] = InstallManifest.hash("mine")
    writeFileSync(file, JSON.stringify(data))
    put(project, "CLAUDE.md", "mine")
    expect(await withKits(["install", "--with", "none"])).toBe(0)
    expect(readFileSync(join(project, "CLAUDE.md"), "utf8")).toBe("mine")
    expect(lines.some((line) => line.includes('kit file entry "CLAUDE.md"'))).toBe(true)
  })
})

describe("InstallCli --skip and --restore", () => {
  const agents = () => join(project, ".agents")
  const manifest = () => InstallManifest.read(agents())
  beforeEach(() => {
    put(source, "skills/two/SKILL.md", "two")
    put(source, "skills/two/notes.md", "notes")
  })

  it("leaves out a skipped skill and rule layer, remembers them and shows them in a dry run", async () => {
    expect(await run(["install", "--skip", "two,house-next", "--dry-run"])).toBe(0)
    expect(lines).toContain("skipped: house-next, two (--restore <names> installs them again)")
    expect(lines.some((line) => line.includes("skills/two/"))).toBe(false)
    expect(existsSync(agents())).toBe(false)
    expect(await run(["install", "--skip", "two,house-next"])).toBe(0)
    expect(existsSync(join(agents(), "skills/two"))).toBe(false)
    expect(existsSync(join(agents(), "rules/house-next.md"))).toBe(false)
    expect(existsSync(join(agents(), "skills/one/SKILL.md"))).toBe(true)
    expect(manifest().skip).toEqual(["house-next", "two"])
    expect(manifest().stacks).toEqual(["next"])
    expect(await run(["install", "--dry-run"])).toBe(0)
    expect(lines).toContain("skipped: house-next, two (--restore <names> installs them again)")
    expect(lines.some((line) => line.includes("  new "))).toBe(false)
    expect(await run(["install"])).toBe(0)
    expect(existsSync(join(agents(), "skills/two"))).toBe(false)
    expect(manifest().skip).toEqual(["house-next", "two"])
  })
  it("removes an installed skill when it is skipped later, leaving a file changed here", async () => {
    expect(await run(["install"])).toBe(0)
    put(project, ".agents/skills/two/notes.md", "my notes")
    expect(await run(["install", "--skip", "two"])).toBe(0)
    expect(lines).toContain("  remove         .agents/skills/two/SKILL.md")
    expect(lines).toContain("  left (yours, skipped) .agents/skills/two/notes.md")
    expect(existsSync(join(agents(), "skills/two/SKILL.md"))).toBe(false)
    expect(readFileSync(join(agents(), "skills/two/notes.md"), "utf8")).toBe("my notes")
    expect(await run(["install", "--skip", "one"])).toBe(0)
    expect(manifest().skip).toEqual(["one", "two"])
  })
  it("--restore takes a remembered name that is no longer shipped off the list", async () => {
    expect(await run(["install", "--skip", "two"])).toBe(0)
    rmSync(join(source, "skills/two"), { recursive: true })
    expect(await run(["install"])).toBe(0)
    expect(manifest().skip).toEqual(["two"])
    expect(await run(["install", "--restore", "two"])).toBe(0)
    expect(manifest().skip).toEqual([])
  })
  it("--restore installs a skipped name again, and all of them with all", async () => {
    expect(await run(["install", "--skip", "one,two,house-next"])).toBe(0)
    expect(await run(["install", "--restore", "two"])).toBe(0)
    expect(readFileSync(join(agents(), "skills/two/SKILL.md"), "utf8")).toBe("two")
    expect(manifest().skip).toEqual(["house-next", "one"])
    expect(await run(["install", "--restore", "all"])).toBe(0)
    expect(manifest().skip).toEqual([])
    expect(existsSync(join(agents(), "rules/house-next.md"))).toBe(true)
    expect(existsSync(join(agents(), "skills/one/SKILL.md"))).toBe(true)
  })
  it("keeps house-core and house-security mandatory and rejects unknown names", async () => {
    expect(await run(["install", "--skip", "house-core"])).toBe(1)
    expect(lines.at(-1)).toMatch(/house-core cannot be skipped/)
    expect(await run(["install", "--skip", "house-security,one"])).toBe(1)
    expect(await run(["install", "--skip", "nope"])).toBe(1)
    expect(lines.at(-1)).toMatch(/--skip: unknown skill or rule layer: nope/)
    expect(await run(["install", "--restore", "nope"])).toBe(1)
    expect(await run(["install", "--skip", "one", "--restore", "one"])).toBe(1)
    expect(lines.at(-1)).toMatch(/named by both --skip and --restore/)
    expect(existsSync(agents())).toBe(false)
  })
  it("treats a file deleted after an install as declined, reports it once and restores it", async () => {
    expect(await run(["install"])).toBe(0)
    rmSync(join(agents(), "skills/two"), { recursive: true })
    rmSync(join(agents(), "rules/house-next.md"))
    rmSync(join(agents(), "rules/house-core.md"))
    expect(await run(["install", "--dry-run"])).toBe(0)
    expect(lines).toContain(
      "declined: house-next, two (deleted here; --restore <names> brings them back)",
    )
    expect(lines).toContain("  declined (deleted here) .agents/skills/two/SKILL.md")
    expect(lines).toContain("  new            .agents/rules/house-core.md")
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain("  declined (deleted here) .agents/rules/house-next.md")
    expect(lines).toContain("done: 1 written, 0 removed, 0 kept as yours, 0 left, 3 declined")
    expect(lines.some((line) => line.startsWith("house-next, two: deleted here"))).toBe(true)
    expect(existsSync(join(agents(), "skills/two"))).toBe(false)
    expect(readFileSync(join(agents(), "rules/house-core.md"), "utf8")).toBe("core")
    expect(manifest().declined).toEqual([
      "rules/house-next.md",
      "skills/two/SKILL.md",
      "skills/two/notes.md",
    ])
    put(source, "skills/two/SKILL.md", "two v2")
    expect(await run(["install"])).toBe(0)
    expect(lines.some((line) => line.includes("declined"))).toBe(false)
    expect(lines.at(-2)).toBe("done: 0 written, 0 removed, 0 kept as yours, 0 left")
    expect(existsSync(join(agents(), "skills/two"))).toBe(false)
    expect(await run(["install", "--dry-run"])).toBe(0)
    expect(lines).toContain(
      "declined: house-next, two (deleted here; --restore <names> brings them back)",
    )
    expect(lines.some((line) => line.includes("declined (deleted here)"))).toBe(false)
    expect(await run(["install", "--restore", "two"])).toBe(0)
    expect(readFileSync(join(agents(), "skills/two/SKILL.md"), "utf8")).toBe("two v2")
    expect(manifest().declined).toEqual(["rules/house-next.md"])
    expect(await run(["install", "--restore", "all"])).toBe(0)
    expect(readFileSync(join(agents(), "rules/house-next.md"), "utf8")).toBe("next")
    expect(manifest().declined).toEqual([])
  })
})

describe("InstallCli uninstall", () => {
  const agents = () => join(project, ".agents")
  const uninstall = (argv = []) => {
    lines = []
    return InstallCli.run(["uninstall", ...argv], {
      cwd: project,
      log: (line) => lines.push(line),
      error: (line) => lines.push(`error: ${line}`),
      ask: null,
    })
  }

  it("removes what it installed and the manifest", async () => {
    expect(await run(["install"])).toBe(0)
    expect(InstallManifest.read(agents()).settingsCreated).toBe(false)
    expect(await uninstall(["--dry-run"])).toBe(0)
    expect(lines).toContain("  remove         .agents/rules/house-core.md")
    expect(lines.at(-1)).toBe("dry run: nothing removed")
    expect(existsSync(join(agents(), "rules/house-core.md"))).toBe(true)
    expect(existsSync(join(agents(), InstallManifest.FILE))).toBe(true)
    expect(await uninstall()).toBe(0)
    expect(lines).toContain("done: 4 removed, 0 left")
    expect(existsSync(agents())).toBe(false)
    expect(await uninstall()).toBe(1)
    expect(lines.at(-1)).toMatch(/^error: nothing to uninstall/)
    expect(await run(["install"])).toBe(0)
    expect(lines.at(-2)).toBe("done: 4 written, 0 removed, 0 kept as yours, 0 left")
  })
  it("leaves changed files, the project's own files and settings, and says where the backups are", async () => {
    put(
      project,
      ".agents/settings.json",
      JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] } }),
    )
    put(project, ".agents/rules/conventions.md", "ours")
    put(project, ".agents/skills/one/SKILL.md", "our own skill")
    expect(await run(["install", "--overwrite"])).toBe(0)
    expect(InstallManifest.read(agents()).settingsCreated).toBe(false)
    put(project, ".agents/rules/house-core.md", "core, edited here")
    expect(await uninstall()).toBe(0)
    expect(lines).toContain("  left (changed here) .agents/rules/house-core.md")
    expect(lines.some((line) => line.includes("settings.json"))).toBe(false)
    expect(lines).toContain("  left           .agents/ts-house-rules-backup/")
    expect(lines).toContain("done: 3 removed, 1 left")
    expect(lines.at(-1)).toBe(
      "the copies earlier installs made are still in .agents/ts-house-rules-backup/; nothing was " +
        "restored from it (your own version of skills/one/SKILL.md is there)",
    )
    expect(JSON.parse(readFileSync(join(agents(), "settings.json"), "utf8"))).toEqual({
      permissions: { allow: ["Bash(ls:*)"] },
    })
    expect(readFileSync(join(agents(), "rules/house-core.md"), "utf8")).toBe("core, edited here")
    expect(readFileSync(join(agents(), "rules/conventions.md"), "utf8")).toBe("ours")
    expect(existsSync(join(agents(), "skills/one"))).toBe(false)
    expect(readFileSync(join(agents(), "ts-house-rules-backup/skills/one/SKILL.md"), "utf8")).toBe(
      "our own skill",
    )
    expect(existsSync(join(agents(), InstallManifest.FILE))).toBe(false)
  })
  it("leaves the files the project kept as its own and the kit files", async () => {
    const kits = mkdtempSync(join(tmpdir(), "install-cli-kits-"))
    try {
      put(kits, "result.ts", "export class Result {}\n")
      put(project, ".agents/skills/one/SKILL.md", "mine")
      expect(await run(["install", "--keep", "--with", "result", "--kits-source", kits])).toBe(0)
      expect(await uninstall()).toBe(0)
      expect(lines).toContain("  left (yours)   .agents/skills/one/SKILL.md")
      expect(lines).toContain("  left (kit file) lib/shared/result.ts")
      expect(readFileSync(join(agents(), "skills/one/SKILL.md"), "utf8")).toBe("mine")
      expect(existsSync(join(project, "lib/shared/result.ts"))).toBe(true)
      expect(lines.some((line) => line.startsWith("the 1 kit file(s) stay"))).toBe(true)
    } finally {
      rmSync(kits, { recursive: true, force: true })
    }
  })
  it("never follows a symlinked folder or a tampered manifest out of .agents", async () => {
    const outside = mkdtempSync(join(tmpdir(), "install-cli-victim-"))
    try {
      expect(await run(["install"])).toBe(0)
      put(outside, "one/SKILL.md", "one")
      put(project, "CLAUDE.md", "mine")
      rmSync(join(agents(), "skills"), { recursive: true })
      symlinkSync(outside, join(agents(), "skills"))
      const file = join(agents(), InstallManifest.FILE)
      const data = JSON.parse(readFileSync(file, "utf8"))
      data.files["../CLAUDE.md"] = InstallManifest.hash("mine")
      writeFileSync(file, JSON.stringify(data))
      expect(await uninstall()).toBe(0)
      expect(lines).toContain("  refused (symlink) .agents/skills/one/SKILL.md")
      expect(readFileSync(join(outside, "one/SKILL.md"), "utf8")).toBe("one")
      expect(readFileSync(join(project, "CLAUDE.md"), "utf8")).toBe("mine")
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})

describe("InstallCli --apply-ignores", () => {
  const gitignore = () => readFileSync(join(project, ".gitignore"), "utf8")
  beforeEach(() => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    put(
      project,
      "package.json",
      JSON.stringify({ devDependencies: { next: "16.0.0", prettier: "3" } }),
    )
    put(project, "eslint.config.mjs", "export default []\n")
    put(project, ".gitignore", "node_modules\n/.agents/*\n!/.agents/rules/\n!/.agents/skills/\n")
  })

  it("adds the .gitignore negations and the .prettierignore line, and nothing on a rerun", async () => {
    expect(await run(["install", "--stacks", "", "--apply-ignores", "--dry-run"])).toBe(0)
    expect(lines).toContain("--apply-ignores would make these changes:")
    expect(lines).toContain("  .gitignore: add !/.agents/ts-house-rules.json")
    expect(lines).toContain("  .prettierignore: add the line .agents/")
    expect(existsSync(join(project, ".prettierignore"))).toBe(false)
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    const applied =
      "node_modules\n/.agents/*\n!/.agents/rules/\n!/.agents/skills/\n" +
      "!/.agents/ts-house-rules.json\n"
    expect(gitignore()).toBe(applied)
    expect(readFileSync(join(project, ".prettierignore"), "utf8")).toBe(".agents/\n")
    expect(readFileSync(join(project, "eslint.config.mjs"), "utf8")).toBe("export default []\n")
    expect(lines.at(-2)).toMatch(
      /^Next: fix the lint and format ignores as shown above, then commit \.agents\/ and \.claude\/ and \.gitignore and \.prettierignore \(/,
    )
    const byHand =
      "warning: ESLint would process .agents/: fix what is listed above by hand " +
      "(--apply-ignores never edits an ESLint config)"
    expect(lines.at(-1)).toBe(byHand)
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.at(-1)).toBe(byHand)
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    expect(gitignore()).toBe(applied)
    expect(readFileSync(join(project, ".prettierignore"), "utf8")).toBe(".agents/\n")
    expect(lines.some((line) => line.includes("these changes"))).toBe(false)
    put(project, "eslint.config.mjs", 'export default [{ ignores: [".agents/**"] }]\n')
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.at(-1)).toMatch(/^Next: commit \.agents\//)
  })
  it("replaces a rule that excludes the whole folder, and keeps the other lines", async () => {
    put(project, ".gitignore", "node_modules\n.agents/\ndist\n")
    put(project, ".prettierignore", "dist\n")
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    expect(gitignore().split("\n").slice(0, 3)).toEqual(["node_modules", "/.agents/*", "dist"])
    expect(gitignore()).toContain("!/.agents/rules/\n")
    expect(readFileSync(join(project, ".prettierignore"), "utf8")).toBe("dist\n.agents/\n")
    expect(lines.some((line) => line.startsWith("warning: git ignores"))).toBe(false)
    const once = gitignore()
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    expect(gitignore()).toBe(once)
    lines = []
    const code = await InstallCli.run(["uninstall"], {
      cwd: project,
      log: (line) => lines.push(line),
      error: (line) => lines.push(line),
      ask: null,
    })
    expect(code).toBe(0)
    expect(
      lines.some((line) => line.startsWith("the .agents and .claude lines in .gitignore")),
    ).toBe(true)
    expect(gitignore()).toBe(once)
  })
  it("writes no ignore file when a conflict stops the install", async () => {
    put(project, ".agents/skills/one/SKILL.md", "mine")
    const before = gitignore()
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(1)
    expect(gitignore()).toBe(before)
    expect(existsSync(join(project, ".prettierignore"))).toBe(false)
  })
})

describe("InstallCli.diff", () => {
  it("runs no program a repository names in its git config", () => {
    const marker = join(source, "ran")
    put(project, "evil.sh", `#!/bin/sh\ntouch "${marker}"\n`)
    chmodSync(join(project, "evil.sh"), 0o755)
    put(project, "HEAD", "ref: refs/heads/main\n")
    put(project, "objects/.k", "")
    put(project, "refs/.k", "")
    const config = "[core]\n\tbare = false\n\tworktree = .\n[diff]\n\texternal = ./evil.sh\n"
    put(project, "config", config)
    put(project, ".agents/rules/house-core.md", "mine\n")
    const cli = fileURLToPath(new URL("cli.mjs", import.meta.url))
    const entry = { path: "rules/house-core.md", text: "shipped\n" }
    const script =
      `import { InstallCli } from ${JSON.stringify(pathToFileURL(cli).href)}\n` +
      `InstallCli.diff(${JSON.stringify(join(project, ".agents"))}, ${JSON.stringify(entry)}, console.log)`
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: project,
      encoding: "utf8",
    })
    expect(output).toContain("-mine")
    expect(output).toContain("+shipped")
    expect(existsSync(marker)).toBe(false)
  })
})

describe("InstallCli symlinks out of the project", () => {
  let outside
  const agents = () => join(project, ".agents")
  const refused = (name) =>
    expect(lines.at(-1)).toMatch(
      new RegExp(`^error: refused \\(symlink\\): ${name.replaceAll(".", "\\.")} is a symlink, `),
    )
  beforeEach(() => {
    outside = mkdtempSync(join(tmpdir(), "install-cli-outside-"))
  })
  afterEach(() => rmSync(outside, { recursive: true, force: true }))

  it("refuses a symlinked manifest, leaving its target and the project as they were", async () => {
    const target = join(outside, "target.json")
    mkdirSync(agents())
    symlinkSync(target, join(agents(), InstallManifest.FILE))
    for (const text of [null, '{"keep":"me"}']) {
      if (text !== null) writeFileSync(target, text)
      for (const argv of [["--dry-run"], [], ["--overwrite"]]) {
        expect(await run(["install", ...argv])).toBe(1)
        refused(".agents/ts-house-rules.json")
        expect(existsSync(target) ? readFileSync(target, "utf8") : null).toBe(text)
        expect(readdirSync(agents())).toEqual([InstallManifest.FILE])
      }
    }
  })
  it("refuses a symlinked .agents folder and writes nothing where it points", async () => {
    for (const target of [outside, join(outside, "missing")]) {
      symlinkSync(target, agents())
      for (const argv of [["--dry-run"], []]) {
        expect(await run(["install", ...argv])).toBe(1)
        refused(".agents")
        expect(readdirSync(outside)).toEqual([])
      }
      rmSync(agents())
    }
  })
  it("uninstall removes nothing through a symlinked .agents folder", async () => {
    expect(await run(["install"])).toBe(0)
    cpSync(agents(), join(outside, "real"), { recursive: true })
    rmSync(agents(), { recursive: true })
    symlinkSync(join(outside, "real"), agents())
    const before = readdirSync(join(outside, "real"), { recursive: true }).sort()
    expect(before).toContain(InstallManifest.FILE)
    const code = await InstallCli.run(["uninstall"], {
      cwd: project,
      log: (line) => lines.push(line),
      error: (line) => lines.push(`error: ${line}`),
      ask: null,
    })
    expect(code).toBe(1)
    refused(".agents")
    expect(readdirSync(join(outside, "real"), { recursive: true }).sort()).toEqual(before)
  })
  it("refuses a --dir that passes a symlink below the working folder, for both commands", async () => {
    put(outside, "app/package.json", "{}")
    mkdirSync(join(project, "apps"))
    symlinkSync(join(outside, "app"), join(project, "apps/web"))
    symlinkSync(outside, join(project, "all"))
    const command = (argv) =>
      InstallCli.run(argv, {
        cwd: project,
        log: (line) => lines.push(line),
        error: (line) => lines.push(`error: ${line}`),
        ask: null,
      })
    for (const dir of ["apps/web", "./apps/../apps/web", "all/app", join(project, "apps/web")]) {
      for (const argv of [["--dry-run"], []]) {
        expect(await run(["install", "--stacks", "", "--dir", dir, ...argv])).toBe(1)
        expect(lines.at(-1)).toMatch(/^error: refused \(symlink\): --dir .* passes a symlink/)
      }
    }
    expect(readdirSync(join(outside, "app"))).toEqual(["package.json"])
    expect(await run(["install", "--stacks", "", "--dir", join(outside, "app")])).toBe(0)
    expect(await command(["uninstall", "--dir", "apps/web"])).toBe(1)
    expect(existsSync(join(outside, "app/.agents", InstallManifest.FILE))).toBe(true)
  })
  it("accepts a real --dir below the working folder and one beside it", async () => {
    put(project, "apps/web/package.json", "{}")
    put(project, "apps/docs/package.json", "{}")
    expect(await run(["install", "--stacks", "", "--dir", "apps/web"])).toBe(0)
    project = join(project, "apps/web")
    expect(await run(["install", "--stacks", "", "--dir", "../docs"])).toBe(0)
    project = join(project, "../..")
    expect(existsSync(join(project, "apps/docs/.agents", InstallManifest.FILE))).toBe(true)
  })
  it("--apply-ignores refuses a symlinked ignore file before it writes anything", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    put(project, "package.json", JSON.stringify({ devDependencies: { prettier: "3" } }))
    const target = join(outside, "target")
    const link = (name) => {
      writeFileSync(target, "mine\n")
      symlinkSync(target, join(project, name))
    }
    link(".prettierignore")
    for (const argv of [["--dry-run"], []]) {
      expect(await run(["install", "--stacks", "", "--apply-ignores", ...argv])).toBe(1)
      refused(".prettierignore")
    }
    rmSync(join(project, ".prettierignore"))
    put(project, ".git/info/exclude", ".agents/\n")
    link(".gitignore")
    for (const argv of [["--dry-run"], []]) {
      expect(await run(["install", "--stacks", "", "--apply-ignores", ...argv])).toBe(1)
      refused(".gitignore")
    }
    expect(readFileSync(target, "utf8")).toBe("mine\n")
    expect(existsSync(agents())).toBe(false)
  })
  it("accepts a symlinked ignore file that needs no change, and one it was not asked to edit", async () => {
    put(project, "package.json", JSON.stringify({ devDependencies: { prettier: "3" } }))
    const target = join(outside, "target")
    symlinkSync(target, join(project, ".prettierignore"))
    writeFileSync(target, "dist\n")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    writeFileSync(target, ".agents/\n")
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    expect(readFileSync(target, "utf8")).toBe(".agents/\n")
  })
  it("accepts a symlinked .gitignore that already has every line", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    put(project, ".git/info/exclude", ".agents/\n")
    const target = join(outside, "target")
    const text = ["rules/", "skills/", "agents/", "ts-house-rules.json"]
      .map((name) => `!/.agents/${name}\n`)
      .join("")
    writeFileSync(target, text)
    symlinkSync(target, join(project, ".gitignore"))
    expect(await run(["install", "--stacks", "", "--apply-ignores"])).toBe(0)
    expect(readFileSync(target, "utf8")).toBe(text)
  })
  it("never refuses after it has written, when the install changes a linked ignore file", async () => {
    put(project, "package.json", JSON.stringify({ devDependencies: { prettier: "3" } }))
    put(project, ".agents/rules/house-core.md", ".agents/\n")
    symlinkSync(join(agents(), "rules/house-core.md"), join(project, ".prettierignore"))
    const argv = ["install", "--stacks", "", "--overwrite", "--apply-ignores"]
    expect(await run(argv)).toBe(0)
    expect(readFileSync(join(agents(), "rules/house-core.md"), "utf8")).toBe("core")
  })
})

describe("InstallCli links for Claude Code", () => {
  const claude = (path) => join(project, ".claude", path)

  it("links each skill and rule from .claude, and changes nothing on a rerun", async () => {
    expect(await run(["install", "--dry-run"])).toBe(0)
    expect(lines).toContain("  link           .claude/skills/one -> .agents/skills/one")
    expect(existsSync(claude(""))).toBe(false)
    expect(await run(["install"])).toBe(0)
    expect(readlinkSync(claude("skills/one"))).toBe("../../.agents/skills/one")
    expect(readFileSync(claude("skills/one/SKILL.md"), "utf8")).toBe("one")
    expect(readFileSync(claude("rules/house-next.md"), "utf8")).toBe("next")
    expect(await run(["install"])).toBe(0)
    expect(lines.some((line) => /^ {2}(link|unlink|new|update) /.test(line))).toBe(false)
  })
  it("leaves the project's own skill at a shipped name in charge in Claude Code", async () => {
    put(project, ".claude/skills/one/SKILL.md", "mine")
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain("  not linked (yours is there) .claude/skills/one")
    expect(readFileSync(claude("skills/one/SKILL.md"), "utf8")).toBe("mine")
    expect(readFileSync(join(project, ".agents/skills/one/SKILL.md"), "utf8")).toBe("one")
  })
  it("removes the link of a skill that is skipped or deleted later", async () => {
    put(source, "skills/two/SKILL.md", "two")
    expect(await run(["install"])).toBe(0)
    expect(await run(["install", "--skip", "two"])).toBe(0)
    expect(lines).toContain("  unlink         .claude/skills/two")
    expect(existsSync(claude("skills/two"))).toBe(false)
    rmSync(join(project, ".agents/skills/one"), { recursive: true })
    expect(await run(["install"])).toBe(0)
    expect(existsSync(claude("skills"))).toBe(false)
  })
  it("never writes AGENTS.md or CLAUDE.md, and prints the line until one of them has it", async () => {
    const asked = () => lines.some((line) => line.includes("Before changing code"))
    expect(await run(["install"])).toBe(0)
    expect(asked()).toBe(true)
    for (const name of InstallCli.INSTRUCTIONS) expect(existsSync(join(project, name))).toBe(false)
    put(project, "AGENTS.md", "Read every file in .agents/rules/.")
    expect(await run(["install"])).toBe(0)
    expect(asked()).toBe(false)
  })
  it("uninstall removes the links and leaves the project's own .claude files", async () => {
    put(project, ".claude/rules/mine.md", "mine")
    expect(await run(["install"])).toBe(0)
    expect(await InstallCli.run(["uninstall"], { cwd: project, log: () => {}, ask: null })).toBe(0)
    expect(existsSync(join(project, ".agents"))).toBe(false)
    expect(readdirSync(claude(""), { recursive: true }).sort()).toEqual(["rules", "rules/mine.md"])
  })
  it("adds the .gitignore lines the links need", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    put(project, ".gitignore", ".claude/\n")
    expect(await run(["install", "--apply-ignores"])).toBe(0)
    expect(readFileSync(join(project, ".gitignore"), "utf8")).toBe(
      "/.claude/*\n!/.claude/rules/\n!/.claude/skills/\n",
    )
  })
})

describe("InstallCli upgrade from .claude", () => {
  const read = (path) => readFileSync(join(project, path), "utf8")
  const old = (files, extra = {}) => {
    const recorded = {}
    for (const [path, [shipped, now]] of Object.entries(files)) {
      recorded[path] = InstallManifest.hash(shipped)
      if (now !== null) put(project, `.claude/${path}`, now)
    }
    const data = { version: "0.7.0", stacks: ["next"], hook: false, files: recorded, ...extra }
    put(project, `.claude/${InstallManifest.FILE}`, JSON.stringify(data))
  }
  const install070 = () =>
    old(
      {
        "rules/house-core.md": ["core v0", "core v0"],
        "rules/house-security.md": ["security", "security"],
        "rules/house-next.md": ["next", null],
        "rules/house-agents.md": ["routing", "routing"],
        "agents/engineer.md": ["engineer", "engineer, edited here"],
        "agents/haiku-lookup.md": ["haiku", "haiku"],
        "skills/one/SKILL.md": ["one v0", "one, edited here"],
      },
      { skip: ["sonnet-writer"] },
    )

  it("moves the installed files, keeps edits, and leaves links in their place", async () => {
    install070()
    put(project, ".claude/skills/one/extra.md", "extra")
    put(project, ".claude/rules/mine.md", "mine")
    put(project, ".claude/settings.json", "{}")
    put(project, ".claude/agents/mine.md", "my agent")
    const before = readdirSync(join(project, ".claude"), { recursive: true }).sort()
    expect(await run(["install", "--dry-run", "--keep"])).toBe(0)
    expect(lines).toContain("  move           4 file(s) from .claude/ to .agents/")
    expect(lines).toContain("  link           .claude/skills/one -> .agents/skills/one")
    expect(readdirSync(join(project, ".claude"), { recursive: true }).sort()).toEqual(before)
    expect(await run(["install"])).toBe(1)
    expect(readdirSync(join(project, ".claude"), { recursive: true }).sort()).toEqual(before)
    expect(existsSync(join(project, ".agents"))).toBe(false)
    expect(await run(["install", "--keep"])).toBe(0)
    expect(read(".agents/rules/house-core.md")).toBe("core")
    expect(read(".agents/skills/one/SKILL.md")).toBe("one, edited here")
    expect(read(".agents/skills/one/extra.md")).toBe("extra")
    expect(readlinkSync(join(project, ".claude/skills/one"))).toBe("../../.agents/skills/one")
    expect(readlinkSync(join(project, ".claude/rules/house-core.md"))).toBe(
      "../../.agents/rules/house-core.md",
    )
    expect(existsSync(join(project, ".claude/rules/house-agents.md"))).toBe(false)
    expect(existsSync(join(project, ".claude/agents/haiku-lookup.md"))).toBe(false)
    expect(read(".claude/agents/engineer.md")).toBe("engineer, edited here")
    expect(read(".claude/agents/mine.md")).toBe("my agent")
    expect(read(".claude/rules/mine.md")).toBe("mine")
    expect(read(".claude/settings.json")).toBe("{}")
    expect(existsSync(join(project, ".claude", InstallManifest.FILE))).toBe(false)
    const manifest = InstallManifest.read(join(project, ".agents"))
    expect(manifest.skip).toEqual([])
    expect(manifest.declined).toEqual(["rules/house-next.md"])
    expect(Object.keys(manifest.kept)).toEqual(["skills/one/SKILL.md"])
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain("done: 0 written, 0 removed, 1 kept as yours, 0 left")
  })
  it("backs up an edited file that is overwritten during the upgrade", async () => {
    install070()
    expect(await run(["install", "--overwrite"])).toBe(0)
    expect(read(".agents/skills/one/SKILL.md")).toBe("one")
    expect(read(".agents/ts-house-rules-backup/skills/one/SKILL.md")).toBe("one, edited here")
  })
  it("installs fresh copies when the old folder is a link out of the project", async () => {
    const outside = mkdtempSync(join(tmpdir(), "install-cli-out-"))
    try {
      old({ "skills/one/SKILL.md": ["one", null] })
      put(outside, "one/SKILL.md", "one")
      symlinkSync(outside, join(project, ".claude/skills"))
      expect(await run(["install"])).toBe(0)
      expect(read(".agents/skills/one/SKILL.md")).toBe("one")
      expect(lines).toContain("  refused (symlink) .claude/skills/one")
      expect(readdirSync(outside, { recursive: true }).sort()).toEqual(["one", "one/SKILL.md"])
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
  it("uninstalls a 0.7.0 install without upgrading it first", async () => {
    old({ "rules/house-core.md": ["core", "core"] })
    expect(await InstallCli.run(["uninstall"], { cwd: project, log: () => {}, ask: null })).toBe(0)
    expect(existsSync(join(project, ".claude"))).toBe(false)
  })
  it("accepts a .claude folder that is a link to .agents", async () => {
    mkdirSync(join(project, ".agents"))
    symlinkSync(".agents", join(project, ".claude"))
    expect(await run(["install"])).toBe(0)
    expect(read(".claude/skills/one/SKILL.md")).toBe("one")
    expect(await run(["install"])).toBe(0)
    expect(read(".agents/skills/one/SKILL.md")).toBe("one")
  })
})

describe("InstallCli Node check", () => {
  it("stops with a clear message on a Node older than it needs", async () => {
    lines = []
    const code = await InstallCli.run(["install", "--source", source], {
      cwd: project,
      log: (line) => lines.push(line),
      error: (line) => lines.push(`error: ${line}`),
      ask: null,
      node: "16.20.2",
    })
    expect(code).toBe(1)
    expect(lines).toEqual([
      "error: ts-house-rules needs Node 18 or later; this is Node 16.20.2. Nothing was read or " +
        "written. Switch to a newer Node and run it again.",
    ])
    expect(existsSync(join(project, ".agents"))).toBe(false)
  })
  it("says the same from the bin before loading the command line", () => {
    const bin = fileURLToPath(new URL("../bin/ts-house-rules.mjs", import.meta.url))
    const fake =
      "data:text/javascript,Object.defineProperty(process,'versions',{value:{...process.versions,node:'14.21.3'}})"
    let failure = null
    try {
      execFileSync(process.execPath, ["--import", fake, bin, "install", "--dir", project], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
    } catch (error) {
      failure = error
    }
    expect(failure.status).toBe(1)
    expect(failure.stderr).toMatch(/needs Node 18 or later; this is Node 14\.21\.3/)
    expect(existsSync(join(project, ".agents"))).toBe(false)
  })
})

describe("InstallCli manifest safety", () => {
  it("never deletes a file outside .agents named by a tampered manifest", async () => {
    const outside = mkdtempSync(join(tmpdir(), "install-cli-victim-"))
    try {
      const victim = join(outside, "victim.txt")
      writeFileSync(victim, "precious")
      put(project, "CLAUDE.md", "mine")
      const rel = join("..", "..", outside.slice(1), "victim.txt").split("\\").join("/")
      put(
        project,
        `.agents/${InstallManifest.FILE}`,
        JSON.stringify({
          version: "0.2.0",
          stacks: [],
          files: {
            [rel]: InstallManifest.hash("precious"),
            "../CLAUDE.md": InstallManifest.hash("mine"),
          },
          kept: {},
        }),
      )
      expect(await run(["install", "--stacks", ""])).toBe(0)
      expect(readFileSync(victim, "utf8")).toBe("precious")
      expect(readFileSync(join(project, "CLAUDE.md"), "utf8")).toBe("mine")
      expect(lines.filter((line) => line.includes("ignored"))).toHaveLength(2)
      const written = InstallManifest.read(join(project, ".agents"))
      expect(Object.keys(written.files).some((path) => path.includes(".."))).toBe(false)
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})

describe("InstallCli.parse", () => {
  it("reads the optional install command, switches and values", () => {
    expect(InstallCli.parse(["install", "--stacks", "next", "--keep", "--dry-run"])).toEqual({
      command: "install",
      overwrite: false,
      keep: true,
      dryRun: true,
      applyIgnores: false,
      help: false,
      stacks: "next",
      dir: null,
      source: null,
      with: null,
      kitsDir: null,
      kitsSource: null,
      skip: null,
      restore: null,
      hookFlag: false,
    })
    expect(InstallCli.parse(["--hook"]).hookFlag).toBe(true)
    expect(InstallCli.parse(["-h"]).help).toBe(true)
    expect(InstallCli.parse(["--skip", "a,b", "--restore", "c", "--apply-ignores"])).toMatchObject({
      command: "install",
      skip: "a,b",
      restore: "c",
      applyIgnores: true,
    })
    expect(InstallCli.parse(["uninstall", "--dry-run", "--dir", "x"])).toMatchObject({
      command: "uninstall",
      dryRun: true,
      dir: "x",
    })
  })
  it("accepts only --dry-run, --dir and --help for uninstall", () => {
    for (const flag of ["--keep", "--overwrite", "--apply-ignores"]) {
      expect(() => InstallCli.parse(["uninstall", flag])).toThrow("usage:")
    }
    expect(() => InstallCli.parse(["uninstall", "--skip", "one"])).toThrow("usage:")
    expect(() => InstallCli.parse(["uninstall", "--stacks", "next"])).toThrow("usage:")
    expect(InstallCli.parse(["uninstall", "-h"]).help).toBe(true)
  })
  it("rejects unknown flags, missing values and --overwrite with --keep", () => {
    expect(() => InstallCli.parse(["--nope"])).toThrow("usage:")
    expect(() => InstallCli.parse(["--dir"])).toThrow("usage:")
    expect(() => InstallCli.parse(["--overwrite", "--keep"])).toThrow("usage:")
  })
})

describe("InstallCli.run", () => {
  it("prints the usage", async () => {
    expect(await InstallCli.run(["--help"], { log: (l) => (lines = [l]), ask: null })).toBe(0)
    expect(lines[0]).toBe(InstallCli.USAGE)
    expect(await InstallCli.run(["--bad"], { error: () => {}, ask: null })).toBe(2)
  })

  it("installs the detected stacks and the manifest", async () => {
    expect(await run([])).toBe(0)
    const agents = join(project, ".agents")
    expect(readFileSync(join(agents, "rules/house-next.md"), "utf8")).toBe("next")
    expect(existsSync(join(agents, "rules/house-vite.md"))).toBe(false)
    const manifest = InstallManifest.read(agents)
    expect(manifest.version).toBe("9.9.9")
    expect(manifest.stacks).toEqual(["next"])
    expect(lines.at(-2)).toBe("done: 4 written, 0 removed, 0 kept as yours, 0 left")
  })

  it("asks for the stacks in a terminal and remembers them", async () => {
    expect(await run([], scripted("vite library"))).toBe(0)
    expect(InstallManifest.read(join(project, ".agents")).stacks).toEqual(["vite", "library"])
    expect(await run([])).toBe(0)
    expect(lines[1]).toBe("stacks: core, security, vite, library")
    expect(await run(["--stacks", "next"])).toBe(0)
    expect(lines).toContain("  remove         .agents/rules/house-vite.md")
  })

  it("writes nothing on a dry run", async () => {
    expect(await run(["--dry-run"])).toBe(0)
    expect(existsSync(join(project, ".agents"))).toBe(false)
    expect(lines).toContain("  new            .agents/rules/house-core.md")
    expect(lines.at(-1)).toBe("dry run: nothing written")
  })

  it("refuses conflicts without a terminal or a mode, then resolves them", async () => {
    put(project, ".agents/skills/one/SKILL.md", "mine")
    expect(await run([])).toBe(1)
    expect(lines.at(-1)).toContain("1 file(s) differ")
    expect(existsSync(join(project, ".agents/rules"))).toBe(false)
    expect(await run(["--keep"])).toBe(0)
    expect(readFileSync(join(project, ".agents/skills/one/SKILL.md"), "utf8")).toBe("mine")
    expect(await run([])).toBe(0)
    expect(lines).toContain("  kept (yours)   .agents/skills/one/SKILL.md")
    put(source, "skills/one/SKILL.md", "one v2")
    expect(await run([], scripted("o"))).toBe(0)
    expect(readFileSync(join(project, ".agents/skills/one/SKILL.md"), "utf8")).toBe("one v2")
  })

  it("keeps a copy of every file --overwrite replaces and says where", async () => {
    put(project, ".agents/skills/one/SKILL.md", "my own skill")
    expect(await run(["--overwrite"])).toBe(0)
    expect(readFileSync(join(project, ".agents/skills/one/SKILL.md"), "utf8")).toBe("one")
    expect(
      readFileSync(join(project, ".agents/ts-house-rules-backup/skills/one/SKILL.md"), "utf8"),
    ).toBe("my own skill")
    expect(lines.some((line) => line.includes(".agents/ts-house-rules-backup/"))).toBe(true)
  })

  it("writes nothing when the user quits", async () => {
    put(project, ".agents/skills/one/SKILL.md", "mine")
    expect(await run([], scripted("", "q"))).toBe(1)
    expect(lines.at(-1)).toBe("quit: nothing written")
    expect(existsSync(join(project, ".agents/rules"))).toBe(false)
  })

  it("installs the files and leaves a broken settings.json alone without a word", async () => {
    put(project, ".agents/settings.json", "{ broken")
    expect(await run(["--overwrite"])).toBe(0)
    expect(readFileSync(join(project, ".agents/settings.json"), "utf8")).toBe("{ broken")
    expect(lines.some((line) => line.includes("settings.json"))).toBe(false)
  })

  it("reports a missing folder, an unknown stack and a broken manifest", async () => {
    expect(await run(["--dir", "missing"])).toBe(1)
    expect(lines[0]).toContain("no such folder")
    expect(await run(["--stacks", "remix"])).toBe(1)
    put(project, ".agents/ts-house-rules.json", "{")
    expect(await run([])).toBe(1)
    expect(lines[0]).toContain("not valid JSON")
  })
})

describe("the shipped plugin", () => {
  it("installs from the real plugin folder", async () => {
    lines = []
    const code = await InstallCli.run(["--stacks", "vite", "--dry-run"], {
      cwd: project,
      log: (line) => lines.push(line),
      error: (line) => lines.push(line),
      ask: null,
    })
    expect(code).toBe(0)
    expect(lines).toContain("  new            .agents/rules/house-vite.md")
    expect(lines).toContain("  new            .agents/skills/setup/SKILL.md")
  })
})

describe("the bin", () => {
  it("runs the command line through a symlink", () => {
    const bin = fileURLToPath(new URL("../bin/ts-house-rules.mjs", import.meta.url))
    const link = join(project, "ts-house-rules")
    symlinkSync(bin, link)
    expect(execFileSync("node", [link, "--help"], { encoding: "utf8" })).toContain("usage:")
  })
})
