import {
  existsSync,
  lstatSync,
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
import { InstallClaude } from "./install-claude.mjs"
import { InstallManifest } from "./install-manifest.mjs"

let root
let claude
let agents
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const entries = (action = "same") => [
  { path: "rules/house-core.md", action },
  { path: "skills/one/SKILL.md", action },
  { path: "skills/one/ref/notes.md", action },
]
const empty = InstallManifest.empty()
const refuse = () => {
  throw Object.assign(new Error("not permitted"), { code: "EPERM" })
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-claude-"))
  claude = join(root, ".claude")
  agents = join(root, ".agents")
  put(agents, "rules/house-core.md", "core")
  put(agents, "skills/one/SKILL.md", "one")
  put(agents, "skills/one/ref/notes.md", "notes")
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("InstallClaude.units", () => {
  it("names each installed rule and each skill folder once", () => {
    expect(InstallClaude.units(entries())).toEqual(["rules/house-core.md", "skills/one"])
    expect(InstallClaude.units(entries("declined"))).toEqual([])
  })
})

describe("InstallClaude.plan and apply", () => {
  it("copies when the system refuses links, and refreshes only untouched copies", () => {
    const plan = InstallClaude.plan(claude, agents, entries(), empty)
    const first = InstallClaude.apply(claude, agents, plan, {}, refuse)
    expect(lstatSync(join(claude, "skills/one")).isSymbolicLink()).toBe(false)
    expect(Object.keys(first.copies).sort()).toEqual(entries().map((entry) => entry.path))
    put(agents, "skills/one/SKILL.md", "one v2")
    put(claude, "rules/house-core.md", "edited in the copy")
    const manifest = { ...empty, ...first }
    const again = InstallClaude.plan(claude, agents, entries(), manifest)
    expect(again).toEqual([
      { path: "rules/house-core.md", action: "left" },
      { path: "skills/one", action: "refresh" },
    ])
    InstallClaude.apply(claude, agents, again, first.copies, refuse)
    expect(readFileSync(join(claude, "skills/one/SKILL.md"), "utf8")).toBe("one v2")
    expect(readFileSync(join(claude, "rules/house-core.md"), "utf8")).toBe("edited in the copy")
  })
  it("leaves a link that points somewhere else, even when its name was recorded", () => {
    mkdirSync(join(claude, "skills"), { recursive: true })
    symlinkSync(root, join(claude, "skills/one"))
    const manifest = { ...empty, links: ["skills/one"] }
    const plan = InstallClaude.plan(claude, agents, entries(), manifest)
    expect(plan).toContainEqual({ path: "skills/one", action: "left" })
    expect(InstallClaude.removable(claude, agents, "skills/one", {})).toBe(false)
  })
  it("writes nothing through a linked folder, and needs no links when it is .agents", () => {
    const outside = mkdtempSync(join(tmpdir(), "install-claude-out-"))
    try {
      mkdirSync(claude)
      symlinkSync(outside, join(claude, "skills"))
      const plan = InstallClaude.plan(claude, agents, entries(), empty)
      expect(plan).toContainEqual({ path: "skills/one", action: "blocked" })
      InstallClaude.apply(claude, agents, plan, {})
      expect(existsSync(join(outside, "one"))).toBe(false)
      rmSync(join(claude, "skills"))
      symlinkSync("../.agents/skills", join(claude, "skills"))
      expect(InstallClaude.plan(claude, agents, entries(), empty)).toContainEqual({
        path: "skills/one",
        action: "shared",
      })
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  })
})
