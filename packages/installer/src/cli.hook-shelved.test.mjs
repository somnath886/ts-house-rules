import {
  chmodSync,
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
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallCli } from "./cli.mjs"
import { InstallManifest } from "./install-manifest.mjs"

const HOOK = "hooks/commit-hygiene.mjs"
const COMMAND = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"'
const LEGACY = { matcher: "Bash", hooks: [{ type: "command", command: COMMAND, timeout: 30 }] }
const SHELVED = /^commit-hygiene hook removed: .*shelved since 0\.6\.1/

let source
let project
let lines
const claude = () => join(project, ".claude")
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const read = (file) => readFileSync(join(claude(), file), "utf8")
const settingsJson = () => JSON.parse(read("settings.json"))
const agents = () => join(project, ".agents")
const manifest = () => InstallManifest.read(agents())
const shelvedLines = () => lines.filter((line) => SHELVED.test(line))
const run = async (argv) => {
  lines = []
  return InstallCli.run([...argv, "--source", source], {
    cwd: project,
    log: (line) => lines.push(line),
    error: (line) => lines.push(`error: ${line}`),
    ask: null,
  })
}
const uninstall = async () => {
  lines = []
  return InstallCli.run(["uninstall"], {
    cwd: project,
    log: (line) => lines.push(line),
    error: (line) => lines.push(`error: ${line}`),
    ask: null,
  })
}
const legacyInstall = async ({
  hookText = "hook",
  settings = { hooks: { PreToolUse: [LEGACY] } },
  settingsCreated = false,
  recordAs = "files",
} = {}) => {
  const shipped = {
    "rules/house-core.md": "core",
    "rules/house-security.md": "security",
    "skills/one/SKILL.md": "one",
  }
  const files = {}
  for (const [path, text] of Object.entries(shipped)) {
    put(claude(), path, text)
    files[path] = InstallManifest.hash(text)
  }
  if (hookText !== null) put(claude(), HOOK, hookText)
  if (settings !== null) put(claude(), "settings.json", `${JSON.stringify(settings, null, 2)}\n`)
  if (recordAs === "files") files[HOOK] = InstallManifest.hash("hook")
  const data = { version: "0.6.0", stacks: [], hook: true, settingsCreated, files }
  if (recordAs === "kept") data.kept = { [HOOK]: InstallManifest.hash("hook") }
  if (recordAs === "declined") data.declined = [HOOK]
  put(claude(), InstallManifest.FILE, JSON.stringify(data, null, 2))
}

beforeEach(() => {
  source = mkdtempSync(join(tmpdir(), "install-shelved-src-"))
  project = mkdtempSync(join(tmpdir(), "install-shelved-dst-"))
  put(source, ".claude-plugin/plugin.json", JSON.stringify({ version: "9.9.9" }))
  for (const name of ["core", "security"]) put(source, `rules/house-${name}.md`, name)
  put(source, "skills/one/SKILL.md", "one")
  put(source, "scripts/commit-hygiene.mjs", "hook")
  put(project, "package.json", "{}")
})
afterEach(() => {
  rmSync(source, { recursive: true, force: true })
  rmSync(project, { recursive: true, force: true })
})

describe("a fresh install with the hook shelved", () => {
  it("copies no hook script, writes no settings.json and records no hook", async () => {
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    expect(existsSync(join(claude(), "settings.json"))).toBe(false)
    expect(Object.keys(manifest().files)).not.toContain(HOOK)
    expect(manifest().hook).toBe(false)
    expect(lines.some((line) => /hook|settings\.json/.test(line))).toBe(false)
    expect(lines).toContain("done: 3 written, 0 removed, 0 kept as yours, 0 left")
  })
  it("warns on --hook and installs without it, and accepts --no-hook as a no-op", async () => {
    expect(await run(["install", "--stacks", "", "--hook"])).toBe(0)
    expect(lines).toContain(
      "warning: --hook is ignored: the commit-hygiene hook is shelved since 0.6.1 and " +
        "ts-house-rules no longer installs it",
    )
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    expect(existsSync(join(claude(), "settings.json"))).toBe(false)
    expect(manifest().hook).toBe(false)
    expect(await run(["install", "--stacks", "", "--no-hook"])).toBe(0)
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    expect(existsSync(join(claude(), "settings.json"))).toBe(false)
  })
})

describe("an upgrade from a 0.6.0 install", () => {
  const projectSettings = () => ({
    permissions: { allow: ["Bash(ls:*)"] },
    env: { EXAMPLE_FLAG: "1" },
    hooks: {
      PreToolUse: [
        LEGACY,
        { matcher: "Bash", hooks: [{ type: "command", command: "node scripts/own-check.mjs" }] },
        { matcher: "Edit", hooks: [{ type: "command", command: "x" }] },
      ],
      PostToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: "y" }] }],
    },
  })

  it("removes the hook file, its settings entry and its manifest entry, and keeps the rest", async () => {
    await legacyInstall({ settings: projectSettings() })
    const before = read("settings.json")
    expect(await run(["install", "--dry-run"])).toBe(0)
    expect(lines).toContain("  remove         .claude/hooks/commit-hygiene.mjs")
    expect(lines).toContain("  hook removed   .claude/settings.json")
    expect(shelvedLines()).toHaveLength(1)
    expect(read(HOOK)).toBe("hook")
    expect(read("settings.json")).toBe(before)
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain("  remove         .claude/hooks/commit-hygiene.mjs")
    expect(lines).toContain("  hook removed   .claude/settings.json")
    expect(shelvedLines()).toHaveLength(1)
    expect(lines).toContain("done: 0 written, 1 removed, 0 kept as yours, 0 left")
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    const { hooks, ...rest } = projectSettings()
    expect(settingsJson()).toEqual({
      ...rest,
      hooks: { PreToolUse: hooks.PreToolUse.slice(1), PostToolUse: hooks.PostToolUse },
    })
    expect(Object.keys(manifest().files)).not.toContain(HOOK)
    expect(manifest()).toMatchObject({ version: "9.9.9", hook: false, settingsCreated: false })
    expect(readFileSync(join(agents(), "rules/house-core.md"), "utf8")).toBe("core")
    const after = read("settings.json")
    expect(await run(["install"])).toBe(0)
    expect(shelvedLines()).toHaveLength(0)
    expect(read("settings.json")).toBe(after)
  })
  it("deletes a settings.json the installer created once only the hook was in it", async () => {
    await legacyInstall({ settingsCreated: true })
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain(
      "  remove         .claude/settings.json (the installer created it and only the hook was in it)",
    )
    expect(existsSync(join(claude(), "settings.json"))).toBe(false)
    expect(manifest().settingsCreated).toBe(false)
  })
  it("empties but keeps a settings.json the project made", async () => {
    await legacyInstall({ settingsCreated: false })
    expect(await run(["install"])).toBe(0)
    expect(read("settings.json")).toBe("{}\n")
  })
  it("keeps a hook script changed here, says so, and still removes the entry", async () => {
    await legacyInstall({ hookText: "hook, edited here", settings: projectSettings() })
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain("  left (yours, no longer shipped) .claude/hooks/commit-hygiene.mjs")
    expect(shelvedLines()).toHaveLength(1)
    expect(read(HOOK)).toBe("hook, edited here")
    expect(JSON.stringify(settingsJson())).not.toContain("commit-hygiene")
    expect(Object.keys(manifest().files)).not.toContain(HOOK)
    expect(await run(["install"])).toBe(0)
    expect(read(HOOK)).toBe("hook, edited here")
    expect(lines.some((line) => /hook|settings\.json/.test(line))).toBe(false)
  })
  it("leaves a hook the project registers again after the upgrade", async () => {
    await legacyInstall({ hookText: "hook, edited here" })
    expect(await run(["install"])).toBe(0)
    const again = `${JSON.stringify({ hooks: { PreToolUse: [LEGACY] } }, null, 2)}\n`
    put(claude(), "settings.json", again)
    expect(await run(["install"])).toBe(0)
    expect(read("settings.json")).toBe(again)
    expect(read(HOOK)).toBe("hook, edited here")
    expect(lines.some((line) => /hook|settings\.json/.test(line))).toBe(false)
  })
  it("leaves a commit-hygiene hook of the project's own on a first install", async () => {
    const own = `${JSON.stringify({ hooks: { PreToolUse: [LEGACY] } }, null, 2)}\n`
    put(claude(), HOOK, "my own hook")
    put(claude(), "settings.json", own)
    expect(await run(["install", "--stacks", ""])).toBe(0)
    expect(read(HOOK)).toBe("my own hook")
    expect(read("settings.json")).toBe(own)
    expect(lines.some((line) => /hook|settings\.json/.test(line))).toBe(false)
  })
  it("keeps compound commands and other events, and says what still names the hook", async () => {
    const compound = { type: "command", command: `${COMMAND} && node scripts/own-scan.mjs` }
    const post = { matcher: "Write", hooks: [{ type: "command", command: COMMAND, timeout: 30 }] }
    const settings = {
      hooks: {
        PreToolUse: [
          LEGACY,
          { matcher: "Bash", hooks: [compound] },
          { matcher: "Edit", hooks: [] },
        ],
        PostToolUse: [post],
      },
    }
    await legacyInstall({ settings })
    expect(await run(["install"])).toBe(0)
    expect(settingsJson()).toEqual({
      hooks: {
        PreToolUse: [
          { matcher: "Bash", hooks: [compound] },
          { matcher: "Edit", hooks: [] },
        ],
        PostToolUse: [post],
      },
    })
    expect(lines).toContain("  hook removed   .claude/settings.json")
    expect(lines).toContain(
      "  by hand        .claude/settings.json still names .claude/hooks/commit-hygiene.mjs; " +
        "remove that hook there",
    )
    expect(shelvedLines()).toHaveLength(1)
  })
  it("refuses to write a symlinked settings.json and changes the file it points at nowhere", async () => {
    await legacyInstall({ settings: null })
    const outside = join(project, "outside-settings.json")
    const text = `${JSON.stringify({ model: "x", hooks: { PreToolUse: [LEGACY] } }, null, 4)}\n`
    writeFileSync(outside, text)
    symlinkSync(outside, join(claude(), "settings.json"))
    expect(await run(["install"])).toBe(0)
    expect(readFileSync(outside, "utf8")).toBe(text)
    expect(lines).toContain(
      "  refused (symlink) .claude/settings.json names the hook; remove it there by hand",
    )
    expect(lines.at(-1)).not.toMatch(/^error/)
  })
  it("changes no file when settings.json cannot be written", async () => {
    await legacyInstall({ settings: { model: "x", hooks: { PreToolUse: [LEGACY] } } })
    chmodSync(join(claude(), "settings.json"), 0o444)
    expect(await run(["install"])).toBe(1)
    expect(read(HOOK)).toBe("hook")
    expect(InstallManifest.read(claude()).version).toBe("0.6.0")
    expect(existsSync(agents())).toBe(false)
    chmodSync(join(claude(), "settings.json"), 0o644)
    expect(await run(["install"])).toBe(0)
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    expect(settingsJson()).toEqual({ model: "x" })
  })
  it("leaves a hook script the project kept as its own and drops it from the manifest", async () => {
    await legacyInstall({ hookText: "mine", recordAs: "kept" })
    expect(await run(["install"])).toBe(0)
    expect(read(HOOK)).toBe("mine")
    expect(lines.some((line) => line.startsWith("  left (yours)   .claude/hooks/"))).toBe(true)
    expect(Object.keys(manifest().kept)).not.toContain(HOOK)
  })
  it("forgets a hook script the project had deleted", async () => {
    await legacyInstall({ hookText: null, recordAs: "declined", settings: null })
    expect(await run(["install"])).toBe(0)
    expect(manifest().declined).toEqual([])
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
  })
  it("points at settings.local.json and a broken settings.json that still name the hook", async () => {
    await legacyInstall({ settings: null })
    const local = JSON.stringify({ hooks: { PreToolUse: [LEGACY] } })
    put(claude(), "settings.local.json", local)
    put(claude(), "settings.json", `{ "hooks": ${JSON.stringify(COMMAND)}`)
    expect(await run(["install"])).toBe(0)
    expect(lines).toContain(
      "  by hand        .claude/settings.local.json names the hook; remove it there",
    )
    expect(lines).toContain(
      "  not changed    .claude/settings.json: .claude/settings.json is not valid JSON; " +
        "remove the hook there by hand",
    )
    expect(read("settings.local.json")).toBe(local)
    expect(read("settings.json")).toBe(`{ "hooks": ${JSON.stringify(COMMAND)}`)
  })
})

describe("uninstall of a 0.6.0 install", () => {
  it("removes the hook file, the settings entry and a settings.json only the hook was in", async () => {
    await legacyInstall({ settingsCreated: true })
    expect(await uninstall()).toBe(0)
    expect(lines).toContain("  remove         .claude/hooks/commit-hygiene.mjs")
    expect(existsSync(claude())).toBe(false)
  })
  it("removes only the hook entry from the project's own settings", async () => {
    await legacyInstall({
      settings: { model: "placeholder", hooks: { PreToolUse: [LEGACY] } },
      settingsCreated: true,
    })
    expect(await uninstall()).toBe(0)
    expect(lines).toContain("  hook removed   .claude/settings.json")
    expect(existsSync(join(claude(), "hooks"))).toBe(false)
    expect(settingsJson()).toEqual({ model: "placeholder" })
  })
})
