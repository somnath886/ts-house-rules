import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallCli } from "./cli.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallSettings } from "./install-settings.mjs"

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
    put(project, ".gitignore", "/.claude/*\n!/.claude/rules/\n!/.claude/skills/\n")
    expect(await run(["install", "--stacks", "", "--dry-run"])).toBe(0)
    expect(lines).toContain("  !/.claude/hooks/")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(
      lines
        .filter((line) => line.includes("gitignored"))
        .map((line) => line.trim().split(/\s+/)[1]),
    ).toEqual([
      ".claude/hooks/commit-hygiene.mjs",
      ".claude/settings.json",
      ".claude/ts-house-rules.json",
    ])
    expect(lines.filter((line) => line.startsWith("  !/"))).toEqual([
      "  !/.claude/hooks/",
      "  !/.claude/settings.json",
      "  !/.claude/ts-house-rules.json",
    ])
    expect(lines.at(-1)).toMatch(/^Next: fix \.gitignore as shown above/)
    expect(readFileSync(join(project, ".gitignore"), "utf8")).toBe(
      "/.claude/*\n!/.claude/rules/\n!/.claude/skills/\n",
    )
  })
  it("says nothing when the install is committable", async () => {
    execFileSync("git", ["init", "-q"], { cwd: project })
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.some((line) => line.includes("gitignored"))).toBe(false)
    expect(lines.at(-1)).toMatch(/^Next: commit \.claude\//)
  })
})

describe("InstallCli lint and format ignores", () => {
  it("asks for ESLint and Prettier ignores of .claude when they are missing", async () => {
    put(
      project,
      "package.json",
      JSON.stringify({ devDependencies: { next: "16.0.0", prettier: "3" } }),
    )
    put(project, "eslint.config.mjs", "export default []\n")
    expect(await run(["install", "--stacks", "", "--dry-run"])).toBe(0)
    expect(lines).toContain(
      '  eslint.config.mjs: add ".claude/**" to its ignores, for example globalIgnores([".claude/**"])',
    )
    expect(lines).toContain("  .prettierignore: add the line .claude/")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.at(-1)).toMatch(/^Next: fix the lint and format ignores as shown above/)
    expect(readFileSync(join(project, "eslint.config.mjs"), "utf8")).toBe("export default []\n")
    expect(existsSync(join(project, ".prettierignore"))).toBe(false)
  })
  it("says nothing once both ignore .claude", async () => {
    put(
      project,
      "package.json",
      JSON.stringify({ devDependencies: { next: "16.0.0", prettier: "3" } }),
    )
    put(project, "eslint.config.mjs", 'export default [{ ignores: [".claude/**"] }]\n')
    put(project, ".prettierignore", ".claude/\n")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(lines.some((line) => line.includes("add these ignores"))).toBe(false)
    expect(lines.at(-1)).toMatch(/^Next: commit \.claude\//)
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
      expect(existsSync(join(home, ".claude"))).toBe(false)
    } finally {
      process.env.HOME = saved
      rmSync(home, { recursive: true, force: true })
    }
    expect(InstallCli.projectProblem("/")).toMatch(/filesystem root/)
    const loose = join(project, "src")
    mkdirSync(loose)
    expect(await run(["install", "--dir", "src", "--stacks", "", "--dry-run"])).toBe(1)
    expect(lines.at(-1)).toMatch(/no package\.json and no \.git/)
    expect(existsSync(join(loose, ".claude"))).toBe(false)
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
    expect(existsSync(join(project, ".claude/rules/house-core.md"))).toBe(true)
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
  const manifest = () => InstallManifest.read(join(project, ".claude"))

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
        join(project, ".claude/ts-house-rules-backup/kits/lib/shared/result.ts"),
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
        join(project, ".claude/ts-house-rules-backup/kits/lib/shared/result.ts"),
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
      expect(InstallManifest.read(join(ws, ".claude")).kitsDir).toBe("apps/web")
    } finally {
      rmSync(ws, { recursive: true, force: true })
    }
  })
  it("ignores a tampered kit entry that is not a kit path", async () => {
    expect(await withKits(["install", "--with", "result"])).toBe(0)
    const file = join(project, ".claude", InstallManifest.FILE)
    const data = JSON.parse(readFileSync(file, "utf8"))
    data.kitFiles["CLAUDE.md"] = InstallManifest.hash("mine")
    writeFileSync(file, JSON.stringify(data))
    put(project, "CLAUDE.md", "mine")
    expect(await withKits(["install", "--with", "none"])).toBe(0)
    expect(readFileSync(join(project, "CLAUDE.md"), "utf8")).toBe("mine")
    expect(lines.some((line) => line.includes('kit file entry "CLAUDE.md"'))).toBe(true)
  })
})

describe("InstallCli hook opt-out", () => {
  const settingsFile = () => join(project, ".claude/settings.json")
  const registered = () =>
    existsSync(settingsFile()) && readFileSync(settingsFile(), "utf8").includes("commit-hygiene")
  const recorded = () => InstallManifest.read(join(project, ".claude")).hook

  it("registers the hook on a first install and records it", async () => {
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(registered()).toBe(true)
    expect(recorded()).toBe(true)
  })
  it("--no-hook removes it, and later runs leave it out until --hook", async () => {
    expect(await run(["install", "--stacks", ""])).toBe(0)
    put(
      project,
      ".claude/settings.json",
      JSON.stringify({
        permissions: { allow: ["Bash(ls:*)"] },
        hooks: {
          PreToolUse: [
            { matcher: "Bash", hooks: [{ type: "command", command: InstallSettings.COMMAND }] },
            { matcher: "Edit", hooks: [{ type: "command", command: "x" }] },
          ],
        },
      }),
    )
    expect(await run(["install", "--stacks", "", "--no-hook"])).toBe(0)
    expect(registered()).toBe(false)
    expect(recorded()).toBe(false)
    const kept = JSON.parse(readFileSync(settingsFile(), "utf8"))
    expect(kept.permissions).toEqual({ allow: ["Bash(ls:*)"] })
    expect(kept.hooks.PreToolUse).toEqual([
      { matcher: "Edit", hooks: [{ type: "command", command: "x" }] },
    ])
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(registered()).toBe(false)
    expect(lines.some((line) => line.includes("run with --hook to add it back"))).toBe(true)
    expect(await run(["install", "--stacks", "", "--hook"])).toBe(0)
    expect(registered()).toBe(true)
    expect(recorded()).toBe(true)
  })
  it("treats a hook removed by hand as turned off", async () => {
    expect(await run(["install", "--stacks", ""])).toBe(0)
    put(project, ".claude/settings.json", "{}\n")
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(readFileSync(settingsFile(), "utf8")).toBe("{}\n")
    expect(recorded()).toBe(false)
  })
  it("keeps a timeout the project changed", async () => {
    put(
      project,
      ".claude/settings.json",
      JSON.stringify({
        hooks: {
          PreToolUse: [
            {
              matcher: "Bash",
              hooks: [{ type: "command", command: InstallSettings.COMMAND, timeout: 5 }],
            },
          ],
        },
      }),
    )
    expect(await run(["install", "--stacks", ""])).toBe(0)
    const hook = JSON.parse(readFileSync(settingsFile(), "utf8")).hooks.PreToolUse[0].hooks[0]
    expect(hook.timeout).toBe(5)
  })
  it("does not add it to settings.json when settings.local.json has it", async () => {
    put(
      project,
      ".claude/settings.local.json",
      JSON.stringify({ hooks: { PreToolUse: [InstallSettings.entry()] } }),
    )
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(registered()).toBe(false)
    expect(lines.some((line) => line.includes("settings.local.json"))).toBe(true)
  })
})

describe("InstallCli manifest safety", () => {
  it("never deletes a file outside .claude named by a tampered manifest", async () => {
    const outside = mkdtempSync(join(tmpdir(), "install-cli-victim-"))
    try {
      const victim = join(outside, "victim.txt")
      writeFileSync(victim, "precious")
      put(project, "CLAUDE.md", "mine")
      const rel = join("..", "..", outside.slice(1), "victim.txt").split("\\").join("/")
      put(
        project,
        `.claude/${InstallManifest.FILE}`,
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
      const written = InstallManifest.read(join(project, ".claude"))
      expect(Object.keys(written.files).some((path) => path.includes(".."))).toBe(false)
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})

describe("InstallCli.parse", () => {
  it("reads the optional install command, switches and values", () => {
    expect(InstallCli.parse(["install", "--stacks", "next", "--keep", "--dry-run"])).toEqual({
      overwrite: false,
      keep: true,
      dryRun: true,
      hookOn: false,
      hookOff: false,
      help: false,
      stacks: "next",
      dir: null,
      source: null,
      with: null,
      kitsDir: null,
      kitsSource: null,
    })
    expect(InstallCli.parse(["-h"]).help).toBe(true)
  })
  it("rejects unknown flags, missing values and --overwrite with --keep", () => {
    expect(() => InstallCli.parse(["--nope"])).toThrow("usage:")
    expect(() => InstallCli.parse(["--dir"])).toThrow("usage:")
    expect(() => InstallCli.parse(["--overwrite", "--keep"])).toThrow("usage:")
    expect(() => InstallCli.parse(["--hook", "--no-hook"])).toThrow("usage:")
  })
})

describe("InstallCli.run", () => {
  it("prints the usage", async () => {
    expect(await InstallCli.run(["--help"], { log: (l) => (lines = [l]), ask: null })).toBe(0)
    expect(lines[0]).toBe(InstallCli.USAGE)
    expect(await InstallCli.run(["--bad"], { error: () => {}, ask: null })).toBe(2)
  })

  it("installs the detected stacks, the hook and the manifest", async () => {
    expect(await run([])).toBe(0)
    const claude = join(project, ".claude")
    expect(readFileSync(join(claude, "rules/house-next.md"), "utf8")).toBe("next")
    expect(existsSync(join(claude, "rules/house-vite.md"))).toBe(false)
    expect(readFileSync(join(claude, "hooks/commit-hygiene.mjs"), "utf8")).toBe("hook")
    const settings = JSON.parse(readFileSync(join(claude, "settings.json"), "utf8"))
    expect(settings.hooks.PreToolUse[0]).toEqual(InstallSettings.entry())
    const manifest = InstallManifest.read(claude)
    expect(manifest.version).toBe("9.9.9")
    expect(manifest.stacks).toEqual(["next"])
    expect(lines.at(-2)).toBe("done: 5 written, 0 removed, 0 kept as yours, 0 left")
  })

  it("asks for the stacks in a terminal and remembers them", async () => {
    expect(await run([], scripted("vite library"))).toBe(0)
    expect(InstallManifest.read(join(project, ".claude")).stacks).toEqual(["vite", "library"])
    expect(await run([])).toBe(0)
    expect(lines[1]).toBe("stacks: core, security, vite, library")
    expect(await run(["--stacks", "next"])).toBe(0)
    expect(lines).toContain("  remove         .claude/rules/house-vite.md")
  })

  it("writes nothing on a dry run", async () => {
    expect(await run(["--dry-run"])).toBe(0)
    expect(existsSync(join(project, ".claude"))).toBe(false)
    expect(lines).toContain("  hook           .claude/settings.json")
    expect(lines.at(-1)).toBe("dry run: nothing written")
  })

  it("refuses conflicts without a terminal or a mode, then resolves them", async () => {
    put(project, ".claude/skills/one/SKILL.md", "mine")
    expect(await run([])).toBe(1)
    expect(lines.at(-1)).toContain("1 file(s) differ")
    expect(existsSync(join(project, ".claude/rules"))).toBe(false)
    expect(await run(["--keep"])).toBe(0)
    expect(readFileSync(join(project, ".claude/skills/one/SKILL.md"), "utf8")).toBe("mine")
    expect(await run([])).toBe(0)
    expect(lines).toContain("  kept (yours)   .claude/skills/one/SKILL.md")
    put(source, "skills/one/SKILL.md", "one v2")
    expect(await run([], scripted("o"))).toBe(0)
    expect(readFileSync(join(project, ".claude/skills/one/SKILL.md"), "utf8")).toBe("one v2")
  })

  it("keeps a copy of every file --overwrite replaces and says where", async () => {
    put(project, ".claude/skills/one/SKILL.md", "my own skill")
    expect(await run(["--overwrite"])).toBe(0)
    expect(readFileSync(join(project, ".claude/skills/one/SKILL.md"), "utf8")).toBe("one")
    expect(
      readFileSync(join(project, ".claude/ts-house-rules-backup/skills/one/SKILL.md"), "utf8"),
    ).toBe("my own skill")
    expect(lines.some((line) => line.includes(".claude/ts-house-rules-backup/"))).toBe(true)
  })

  it("writes nothing when the user quits", async () => {
    put(project, ".claude/skills/one/SKILL.md", "mine")
    expect(await run([], scripted("", "q"))).toBe(1)
    expect(lines.at(-1)).toBe("quit: nothing written")
    expect(existsSync(join(project, ".claude/rules"))).toBe(false)
  })

  it("installs the files but leaves a broken settings.json alone", async () => {
    put(project, ".claude/settings.json", "{ broken")
    expect(await run(["--overwrite"])).toBe(0)
    expect(readFileSync(join(project, ".claude/settings.json"), "utf8")).toBe("{ broken")
    expect(lines.some((line) => line.startsWith("add the commit-hygiene hook"))).toBe(true)
  })

  it("reports a missing folder, an unknown stack and a broken manifest", async () => {
    expect(await run(["--dir", "missing"])).toBe(1)
    expect(lines[0]).toContain("no such folder")
    expect(await run(["--stacks", "remix"])).toBe(1)
    put(project, ".claude/ts-house-rules.json", "{")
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
    expect(lines).toContain("  new            .claude/rules/house-vite.md")
    expect(lines).toContain("  new            .claude/skills/setup/SKILL.md")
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
