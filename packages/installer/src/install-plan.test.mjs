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
import { InstallPlan } from "./install-plan.mjs"

let source
let claude
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const actions = (entries) => Object.fromEntries(entries.map((e) => [e.path, e.action]))

beforeEach(() => {
  source = mkdtempSync(join(tmpdir(), "install-plan-src-"))
  claude = join(mkdtempSync(join(tmpdir(), "install-plan-dst-")), ".claude")
  for (const name of ["core", "security", "agents", "next", "vite"])
    put(source, `rules/house-${name}.md`, name)
  put(source, "skills/one/SKILL.md", "one")
  put(source, "agents/helper.md", "helper")
  put(source, "skills/one/ref/notes.md", "notes")
  put(source, "scripts/commit-hygiene.mjs", "hook")
})
afterEach(() => {
  rmSync(source, { recursive: true, force: true })
  rmSync(dirname(claude), { recursive: true, force: true })
})

describe("InstallPlan.sources", () => {
  it("takes the always rules, the chosen stacks, every skill file and the agents, not the hook", () => {
    expect([...InstallPlan.sources(source, ["next"]).keys()]).toEqual([
      "rules/house-core.md",
      "rules/house-security.md",
      "rules/house-agents.md",
      "rules/house-next.md",
      "skills/one/SKILL.md",
      "skills/one/ref/notes.md",
      "agents/helper.md",
    ])
  })
  it("takes only top-level kebab-case agent files, and none when the folder is missing", () => {
    put(source, "agents/Bad_Name.md", "bad")
    put(source, "agents/notes.txt", "notes")
    put(source, "agents/nested/deep.md", "deep")
    expect(InstallPlan.agentNames(source)).toEqual(["helper"])
    rmSync(join(source, "agents"), { recursive: true })
    expect(InstallPlan.agentNames(source)).toEqual([])
    expect([...InstallPlan.sources(source, []).keys()]).not.toContain("agents/helper.md")
  })
})

describe("InstallPlan.build and apply", () => {
  it("removes the hook script a 0.6.0 install wrote, and leaves one changed here", () => {
    const sources = InstallPlan.sources(source, [])
    const recorded = { "hooks/commit-hygiene.mjs": InstallManifest.hash("hook") }
    const manifest = { ...InstallManifest.empty(), version: "0.6.0", files: recorded }
    put(claude, "hooks/commit-hygiene.mjs", "hook")
    const entries = InstallPlan.build(claude, sources, manifest)
    expect(actions(entries)["hooks/commit-hygiene.mjs"]).toBe("remove")
    const applied = InstallPlan.apply(claude, entries, new Map(), { version: "2", stacks: [] })
    expect(applied.done.removed).toEqual(["hooks/commit-hygiene.mjs"])
    expect(existsSync(join(claude, "hooks"))).toBe(false)
    expect(applied.manifest.files).not.toHaveProperty("hooks/commit-hygiene.mjs")
    put(claude, "hooks/commit-hygiene.mjs", "hook, edited here")
    const changed = InstallPlan.build(claude, sources, manifest)
    expect(actions(changed)["hooks/commit-hygiene.mjs"]).toBe("orphan")
    const kept = InstallPlan.apply(claude, changed, new Map(), { version: "2", stacks: [] })
    expect(kept.done.orphaned).toEqual(["hooks/commit-hygiene.mjs"])
    expect(readFileSync(join(claude, "hooks/commit-hygiene.mjs"), "utf8")).toBe("hook, edited here")
    expect(kept.manifest.files).not.toHaveProperty("hooks/commit-hygiene.mjs")
  })

  it("creates everything on a first install and records the hashes", () => {
    const entries = InstallPlan.build(
      claude,
      InstallPlan.sources(source, []),
      InstallManifest.empty(),
    )
    expect(new Set(entries.map((e) => e.action))).toEqual(new Set(["create"]))
    const { manifest, done } = InstallPlan.apply(claude, entries, new Map(), {
      version: "1",
      stacks: [],
    })
    expect(done.written).toHaveLength(6)
    expect(existsSync(join(claude, "hooks"))).toBe(false)
    expect(readFileSync(join(claude, "skills/one/ref/notes.md"), "utf8")).toBe("notes")
    expect(manifest.files["rules/house-core.md"]).toBe(InstallManifest.hash("core"))
  })

  it("updates untouched files, keeps changed ones, removes dropped ones", () => {
    const first = InstallPlan.build(
      claude,
      InstallPlan.sources(source, ["next"]),
      InstallManifest.empty(),
    )
    const { manifest } = InstallPlan.apply(claude, first, new Map(), {
      version: "1",
      stacks: ["next"],
    })
    put(source, "rules/house-core.md", "core v2")
    put(source, "skills/one/SKILL.md", "one v2")
    put(claude, "skills/one/SKILL.md", "one, edited here")
    put(claude, "skills/one/ref/notes.md", "notes, edited here")
    rmSync(join(source, "skills/one/ref/notes.md"))
    const entries = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest)
    expect(actions(entries)).toEqual({
      "rules/house-core.md": "update",
      "rules/house-security.md": "same",
      "rules/house-agents.md": "same",
      "skills/one/SKILL.md": "conflict",
      "agents/helper.md": "same",
      "rules/house-next.md": "remove",
      "skills/one/ref/notes.md": "orphan",
    })
    const { manifest: next, done } = InstallPlan.apply(claude, entries, new Map(), {
      version: "2",
      stacks: [],
    })
    expect(done).toEqual({
      written: ["rules/house-core.md"],
      removed: ["rules/house-next.md"],
      skipped: ["skills/one/SKILL.md"],
      orphaned: ["skills/one/ref/notes.md"],
      blocked: [],
      backedUp: [],
      declined: [],
    })
    expect(existsSync(join(claude, "rules/house-next.md"))).toBe(false)
    expect(next.kept).toEqual({ "skills/one/SKILL.md": InstallManifest.hash("one v2") })
    expect(next.files["skills/one/SKILL.md"]).toBeUndefined()
    expect(next.version).toBe("2")
  })

  it("keeps a skipped file silently until the shipped version changes", () => {
    put(claude, "skills/one/SKILL.md", "mine")
    const sources = InstallPlan.sources(source, [])
    const first = InstallPlan.build(claude, sources, InstallManifest.empty())
    expect(actions(first)["skills/one/SKILL.md"]).toBe("conflict")
    const { manifest } = InstallPlan.apply(claude, first, new Map(), { version: "1", stacks: [] })
    expect(actions(InstallPlan.build(claude, sources, manifest))["skills/one/SKILL.md"]).toBe(
      "kept",
    )
    put(source, "skills/one/SKILL.md", "one v2")
    const later = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest)
    expect(actions(later)["skills/one/SKILL.md"]).toBe("conflict")
  })

  it("overwrites a conflict when chosen", () => {
    put(claude, "skills/one/SKILL.md", "mine")
    const entries = InstallPlan.build(
      claude,
      InstallPlan.sources(source, []),
      InstallManifest.empty(),
    )
    const choices = new Map([["skills/one/SKILL.md", "overwrite"]])
    const { manifest, done } = InstallPlan.apply(claude, entries, choices, {
      version: "1",
      stacks: [],
    })
    expect(readFileSync(join(claude, "skills/one/SKILL.md"), "utf8")).toBe("one")
    expect(manifest.files["skills/one/SKILL.md"]).toBe(InstallManifest.hash("one"))
    expect(done.backedUp).toEqual(["skills/one/SKILL.md"])
    expect(readFileSync(join(claude, InstallPlan.backupPath("skills/one/SKILL.md")), "utf8")).toBe(
      "mine",
    )
  })

  it("backs up only the files it overwrites, never creates or updates", () => {
    const entries = InstallPlan.build(
      claude,
      InstallPlan.sources(source, []),
      InstallManifest.empty(),
    )
    const { done } = InstallPlan.apply(claude, entries, new Map(), { version: "1", stacks: [] })
    expect(done.backedUp).toEqual([])
    expect(existsSync(join(claude, InstallPlan.BACKUP_DIR))).toBe(false)
  })

  it("never overwrites an earlier backup: the same copy is reused, a different one gets a suffix", () => {
    const overwrite = (mine) => {
      put(claude, "skills/one/SKILL.md", mine)
      const entries = InstallPlan.build(
        claude,
        InstallPlan.sources(source, []),
        InstallManifest.empty(),
      )
      const choices = new Map([["skills/one/SKILL.md", "overwrite"]])
      return InstallPlan.apply(claude, entries, choices, { version: "1", stacks: [] }).done
    }
    const backup = (suffix) =>
      join(claude, `${InstallPlan.backupPath("skills/one/SKILL.md")}${suffix}`)
    expect(overwrite("first").backedUp).toEqual(["skills/one/SKILL.md"])
    expect(overwrite("second").backedUp).toEqual(["skills/one/SKILL.md"])
    expect(overwrite("first").backedUp).toEqual(["skills/one/SKILL.md"])
    expect(overwrite("third").backedUp).toEqual(["skills/one/SKILL.md"])
    expect(readFileSync(backup(""), "utf8")).toBe("first")
    expect(readFileSync(backup(".1"), "utf8")).toBe("second")
    expect(readFileSync(backup(".2"), "utf8")).toBe("third")
    expect(existsSync(backup(".3"))).toBe(false)
    expect(InstallPlan.backup(claude, "skills/one/SKILL.md")).toBe(
      `${InstallPlan.backupPath("skills/one/SKILL.md")}.3`,
    )
  })

  it("makes no backup when the project file already equals the shipped text", () => {
    put(claude, "skills/one/SKILL.md", "one")
    const entries = [
      {
        path: "skills/one/SKILL.md",
        action: "conflict",
        text: "one",
        upstream: InstallManifest.hash("one"),
      },
    ]
    const choices = new Map([["skills/one/SKILL.md", "overwrite"]])
    const { done } = InstallPlan.apply(claude, entries, choices, { version: "1", stacks: [] })
    expect(done.written).toEqual(["skills/one/SKILL.md"])
    expect(done.backedUp).toEqual([])
    expect(existsSync(join(claude, InstallPlan.BACKUP_DIR))).toBe(false)
  })

  it("treats a file deleted after an install as declined until it is restored", () => {
    const sources = InstallPlan.sources(source, ["next"])
    const options = { declinable: (path) => path !== "rules/house-core.md" }
    const base = { version: "1", stacks: ["next"] }
    const first = InstallPlan.build(claude, sources, InstallManifest.empty(), options)
    const { manifest } = InstallPlan.apply(claude, first, new Map(), base, options)
    for (const file of ["skills/one/SKILL.md", "rules/house-core.md", "rules/house-next.md"]) {
      rmSync(join(claude, file))
    }
    const second = InstallPlan.build(claude, sources, manifest, options)
    expect(actions(second)).toMatchObject({
      "skills/one/SKILL.md": "declined",
      "rules/house-next.md": "declined",
      "rules/house-core.md": "create",
      "skills/one/ref/notes.md": "same",
    })
    expect(second.filter((entry) => entry.action === "declined").map((e) => e.fresh)).toEqual([
      true,
      true,
    ])
    const applied = InstallPlan.apply(claude, second, new Map(), base, options)
    expect(applied.done.declined).toEqual(["rules/house-next.md", "skills/one/SKILL.md"])
    expect(applied.manifest.declined).toEqual(["rules/house-next.md", "skills/one/SKILL.md"])
    expect(existsSync(join(claude, "skills/one/SKILL.md"))).toBe(false)
    put(source, "skills/one/SKILL.md", "one v2")
    const third = InstallPlan.build(
      claude,
      InstallPlan.sources(source, ["next"]),
      applied.manifest,
      options,
    )
    expect(third.filter((entry) => entry.action === "declined").map((e) => e.fresh)).toEqual([
      false,
      false,
    ])
    const quiet = InstallPlan.apply(claude, third, new Map(), base, options)
    expect(quiet.done.declined).toEqual([])
    expect(quiet.manifest.declined).toEqual(["rules/house-next.md", "skills/one/SKILL.md"])
    const restored = InstallPlan.build(
      claude,
      InstallPlan.sources(source, ["next"]),
      quiet.manifest,
      { ...options, restore: (path) => path.startsWith("skills/one/") },
    )
    expect(actions(restored)).toMatchObject({
      "skills/one/SKILL.md": "create",
      "rules/house-next.md": "declined",
    })
    const back = InstallPlan.apply(claude, restored, new Map(), base, options)
    expect(readFileSync(join(claude, "skills/one/SKILL.md"), "utf8")).toBe("one v2")
    expect(back.manifest.declined).toEqual(["rules/house-next.md"])
  })

  it("re-creates a deleted file when nothing is declinable, as the kits plan does", () => {
    const sources = InstallPlan.sources(source, [])
    const first = InstallPlan.build(claude, sources, InstallManifest.empty())
    const { manifest } = InstallPlan.apply(claude, first, new Map(), { version: "1", stacks: [] })
    rmSync(join(claude, "skills/one/SKILL.md"))
    expect(actions(InstallPlan.build(claude, sources, manifest))["skills/one/SKILL.md"]).toBe(
      "create",
    )
  })

  it("refuses to overwrite when the backup folder is a symlink", () => {
    const outside = mkdtempSync(join(tmpdir(), "install-plan-backup-"))
    try {
      put(claude, "skills/one/SKILL.md", "mine")
      symlinkSync(outside, join(claude, InstallPlan.BACKUP_DIR))
      const entries = InstallPlan.build(
        claude,
        InstallPlan.sources(source, []),
        InstallManifest.empty(),
      )
      const choices = new Map([["skills/one/SKILL.md", "overwrite"]])
      const { done } = InstallPlan.apply(claude, entries, choices, { version: "1", stacks: [] })
      expect(done.blocked).toEqual(["skills/one/SKILL.md"])
      expect(readFileSync(join(claude, "skills/one/SKILL.md"), "utf8")).toBe("mine")
      expect(existsSync(join(outside, "skills"))).toBe(false)
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })

  it("prunes folders a removal empties, never .claude itself", () => {
    const first = InstallPlan.build(
      claude,
      InstallPlan.sources(source, []),
      InstallManifest.empty(),
    )
    const { manifest } = InstallPlan.apply(claude, first, new Map(), { version: "1", stacks: [] })
    rmSync(join(source, "skills"), { recursive: true })
    mkdirSync(join(source, "skills"))
    const entries = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest)
    InstallPlan.apply(claude, entries, new Map(), { version: "2", stacks: [] })
    expect(existsSync(join(claude, "skills"))).toBe(false)
    expect(existsSync(join(claude, "rules"))).toBe(true)
  })

  it("never writes or removes through a symlink inside .claude", () => {
    const outside = mkdtempSync(join(tmpdir(), "install-plan-outside-"))
    try {
      mkdirSync(claude, { recursive: true })
      symlinkSync(outside, join(claude, "skills"))
      put(outside, "one/ref/notes.md", "theirs")
      const manifest = {
        ...InstallManifest.empty(),
        files: { "skills/old/SKILL.md": InstallManifest.hash("old") },
      }
      put(outside, "old/SKILL.md", "old")
      const entries = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest)
      const blocked = entries.filter((e) => e.action === "blocked").map((e) => e.path)
      expect(blocked.sort()).toEqual([
        "skills/old/SKILL.md",
        "skills/one/SKILL.md",
        "skills/one/ref/notes.md",
      ])
      const { done } = InstallPlan.apply(claude, entries, new Map(), { version: "1", stacks: [] })
      expect(done.blocked).toHaveLength(3)
      expect(readFileSync(join(outside, "one/ref/notes.md"), "utf8")).toBe("theirs")
      expect(existsSync(join(outside, "old/SKILL.md"))).toBe(true)
      expect(existsSync(join(outside, "one/SKILL.md"))).toBe(false)
      expect(readFileSync(join(claude, "rules/house-core.md"), "utf8")).toBe("core")
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })

  it("apply refuses an entry whose path is not a shipped path", () => {
    const victim = join(dirname(claude), "CLAUDE.md")
    writeFileSync(victim, "mine")
    const entries = [{ path: "../CLAUDE.md", action: "remove", text: null, upstream: null }]
    const { done } = InstallPlan.apply(claude, entries, new Map(), { version: "1", stacks: [] })
    expect(done.blocked).toEqual(["../CLAUDE.md"])
    expect(readFileSync(victim, "utf8")).toBe("mine")
  })

  it("compares through normalize and backs up updates when asked", () => {
    const options = { normalize: (text) => text.replace(/\s+/g, ""), backupUpdates: true }
    const first = InstallPlan.build(
      claude,
      InstallPlan.sources(source, []),
      InstallManifest.empty(),
      options,
    )
    const { manifest } = InstallPlan.apply(
      claude,
      first,
      new Map(),
      { version: "1", stacks: [] },
      options,
    )
    put(claude, "rules/house-core.md", " core \n")
    const again = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest, options)
    expect(actions(again)["rules/house-core.md"]).toBe("same")
    put(source, "rules/house-core.md", "core v2")
    const next = InstallPlan.build(claude, InstallPlan.sources(source, []), manifest, options)
    expect(actions(next)["rules/house-core.md"]).toBe("update")
    const { done } = InstallPlan.apply(
      claude,
      next,
      new Map(),
      { version: "2", stacks: [] },
      options,
    )
    expect(done.backedUp).toEqual(["rules/house-core.md"])
    expect(readFileSync(join(claude, InstallPlan.backupPath("rules/house-core.md")), "utf8")).toBe(
      " core \n",
    )
  })

  it("counts actions", () => {
    expect(
      InstallPlan.count([{ action: "create" }, { action: "create" }, { action: "same" }]),
    ).toEqual({
      create: 2,
      same: 1,
    })
  })
})
