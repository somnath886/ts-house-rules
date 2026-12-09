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
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallSettings } from "./install-settings.mjs"
import { InstallUninstall } from "./install-uninstall.mjs"

let claude
const put = (file, text) => {
  mkdirSync(dirname(join(claude, file)), { recursive: true })
  writeFileSync(join(claude, file), text)
}
const manifest = (extra = {}) => ({
  ...InstallManifest.empty(),
  version: "1.0.0",
  files: {
    "rules/house-core.md": InstallManifest.hash("core"),
    "skills/one/SKILL.md": InstallManifest.hash("one"),
    "skills/gone/SKILL.md": InstallManifest.hash("gone"),
    "hooks/commit-hygiene.mjs": InstallManifest.hash("hook"),
  },
  kept: { "skills/mine/SKILL.md": InstallManifest.hash("shipped") },
  ...extra,
})
const hooked = () =>
  `${JSON.stringify(
    {
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              {
                type: "command",
                command: `node "$CLAUDE_PROJECT_DIR/${InstallSettings.SCRIPT}"`,
                timeout: 30,
              },
            ],
          },
        ],
      },
    },
    null,
    2,
  )}\n`

beforeEach(() => {
  claude = join(mkdtempSync(join(tmpdir(), "install-uninstall-")), ".claude")
  put("rules/house-core.md", "core")
  put("skills/one/SKILL.md", "one, edited here")
  put("skills/mine/SKILL.md", "mine")
  put("hooks/commit-hygiene.mjs", "hook")
  put(InstallManifest.FILE, "{}")
})
afterEach(() => rmSync(dirname(claude), { recursive: true, force: true }))

describe("InstallUninstall.entries", () => {
  it("removes unchanged files, leaves changed and kept ones, and skips missing ones", () => {
    expect(InstallUninstall.entries(claude, manifest())).toEqual([
      { path: "hooks/commit-hygiene.mjs", action: "remove" },
      { path: "rules/house-core.md", action: "remove" },
      { path: "skills/mine/SKILL.md", action: "kept" },
      { path: "skills/one/SKILL.md", action: "changed" },
    ])
  })
  it("blocks a path behind a symlink", () => {
    const outside = mkdtempSync(join(tmpdir(), "install-uninstall-out-"))
    try {
      rmSync(join(claude, "rules"), { recursive: true })
      mkdirSync(join(outside, "rules"))
      writeFileSync(join(outside, "rules/house-core.md"), "core")
      symlinkSync(join(outside, "rules"), join(claude, "rules"))
      const entries = InstallUninstall.entries(claude, manifest())
      expect(entries).toContainEqual({ path: "rules/house-core.md", action: "blocked" })
      const done = InstallUninstall.apply(claude, entries, { action: "none" })
      expect(done.blocked).toEqual(["rules/house-core.md"])
      expect(readFileSync(join(outside, "rules/house-core.md"), "utf8")).toBe("core")
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})

describe("InstallUninstall.settings", () => {
  it("does nothing without a settings file or without the hook", () => {
    expect(InstallUninstall.settings(claude, manifest())).toMatchObject({ action: "none" })
    put("settings.json", '{"model":"x"}')
    expect(InstallUninstall.settings(claude, manifest())).toMatchObject({ action: "none" })
  })
  it("deletes the file only when the installer made it and nothing else is in it", () => {
    put("settings.json", hooked())
    expect(InstallUninstall.settings(claude, manifest({ settingsCreated: true })).action).toBe(
      "delete",
    )
    const plan = InstallUninstall.settings(claude, manifest({ settingsCreated: false }))
    expect(plan.action).toBe("write")
    expect(plan.text).toBe("{}\n")
    put("settings.json", JSON.stringify({ ...JSON.parse(hooked()), model: "x" }))
    const kept = InstallUninstall.settings(claude, manifest({ settingsCreated: true }))
    expect(kept.action).toBe("write")
    expect(JSON.parse(kept.text)).toEqual({ model: "x" })
  })
  it("reports a broken file that names the hook and a hook in settings.local.json", () => {
    put("settings.json", `{ "broken": "${InstallSettings.SCRIPT}"`)
    put("settings.local.json", hooked())
    const plan = InstallUninstall.settings(claude, manifest())
    expect(plan.action).toBe("error")
    expect(plan.error).toMatch(/not valid JSON/)
    expect(plan.local).toBe(true)
    put("settings.json", "{ broken")
    expect(InstallUninstall.settings(claude, manifest()).action).toBe("none")
  })
  it("leaves settings alone for a manifest that never registered the hook", () => {
    put("settings.json", hooked())
    put("settings.local.json", hooked())
    expect(InstallUninstall.settings(claude, manifest({ hook: false }))).toMatchObject({
      action: "none",
      local: false,
    })
  })
  it("refuses a symlinked settings.json that names the hook", () => {
    const outside = mkdtempSync(join(tmpdir(), "install-uninstall-out-"))
    try {
      writeFileSync(join(outside, "settings.json"), hooked())
      symlinkSync(join(outside, "settings.json"), join(claude, "settings.json"))
      const plan = InstallUninstall.settings(claude, manifest())
      expect(plan).toMatchObject({ action: "error", error: "it is a symlink" })
      InstallUninstall.apply(claude, [], plan)
      expect(readFileSync(join(outside, "settings.json"), "utf8")).toBe(hooked())
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})

describe("InstallUninstall.ignoreLinesLeft", () => {
  it("is true only when the project's .gitignore re-includes the manifest", () => {
    const root = dirname(claude)
    expect(InstallUninstall.ignoreLinesLeft(root)).toBe(false)
    writeFileSync(join(root, ".gitignore"), "/.claude/*\n!/.claude/rules/\n")
    expect(InstallUninstall.ignoreLinesLeft(root)).toBe(false)
    writeFileSync(join(root, ".gitignore"), "/.claude/*\r\n!/.claude/ts-house-rules.json\r\n")
    expect(InstallUninstall.ignoreLinesLeft(root)).toBe(true)
  })
})

describe("InstallUninstall.apply", () => {
  it("deletes the planned files, prunes empty folders and removes the manifest", () => {
    put("settings.json", hooked())
    const plan = manifest({ settingsCreated: true })
    const done = InstallUninstall.apply(
      claude,
      InstallUninstall.entries(claude, plan),
      InstallUninstall.settings(claude, plan),
    )
    expect(done).toEqual({
      removed: ["hooks/commit-hygiene.mjs", "rules/house-core.md"],
      left: ["skills/mine/SKILL.md", "skills/one/SKILL.md"],
      blocked: [],
    })
    expect(existsSync(join(claude, "hooks"))).toBe(false)
    expect(existsSync(join(claude, "rules"))).toBe(false)
    expect(existsSync(join(claude, "settings.json"))).toBe(false)
    expect(existsSync(join(claude, InstallManifest.FILE))).toBe(false)
    expect(readFileSync(join(claude, "skills/one/SKILL.md"), "utf8")).toBe("one, edited here")
  })
  it("writes the settings without the hook and removes .claude when nothing is left in it", () => {
    rmSync(join(claude, "skills"), { recursive: true })
    put("settings.json", JSON.stringify({ ...JSON.parse(hooked()), model: "x" }))
    const plan = manifest()
    InstallUninstall.apply(
      claude,
      InstallUninstall.entries(claude, plan),
      InstallUninstall.settings(claude, plan),
    )
    expect(JSON.parse(readFileSync(join(claude, "settings.json"), "utf8"))).toEqual({ model: "x" })
    rmSync(join(claude, "settings.json"))
    put(InstallManifest.FILE, "{}")
    InstallUninstall.apply(claude, [], { action: "none" })
    expect(existsSync(claude)).toBe(false)
  })
})
