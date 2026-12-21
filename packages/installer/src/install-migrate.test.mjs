import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallMigrate } from "./install-migrate.mjs"

let root
let claude
let agents
const put = (base, file, text) => {
  mkdirSync(dirname(join(base, file)), { recursive: true })
  writeFileSync(join(base, file), text)
}
const legacy = () => ({
  ...InstallManifest.empty(),
  version: "0.7.0",
  files: {
    "skills/one/SKILL.md": InstallManifest.hash("one"),
    "skills/one/dropped.md": InstallManifest.hash("dropped"),
    "agents/engineer.md": InstallManifest.hash("engineer"),
  },
})
const sources = new Map([
  ["skills/one/SKILL.md", "one"],
  ["skills/two/SKILL.md", "two"],
])

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-migrate-"))
  claude = join(root, ".claude")
  agents = join(root, ".agents")
  put(claude, "skills/one/SKILL.md", "one")
  put(claude, "skills/one/dropped.md", "dropped")
  put(claude, "skills/one/mine.md", "mine")
  put(claude, "skills/two/SKILL.md", "the project's own two")
  put(claude, "agents/engineer.md", "engineer")
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("InstallMigrate", () => {
  it("moves the recorded skill with the project's files in it, and nothing unrecorded", () => {
    const moves = InstallMigrate.moves(claude, agents, legacy(), sources)
    expect([...moves]).toEqual(["skills/one/SKILL.md", "skills/one/mine.md"])
    const left = InstallMigrate.leftovers(claude, legacy(), moves)
    expect(left.map((entry) => [entry.display, entry.action])).toEqual([
      [".claude/skills/one/dropped.md", "remove"],
      [".claude/agents/engineer.md", "remove"],
    ])
    InstallMigrate.move(claude, agents, moves)
    expect(readFileSync(join(agents, "skills/one/mine.md"), "utf8")).toBe("mine")
    expect(existsSync(join(claude, "skills/one/mine.md"))).toBe(false)
    expect(existsSync(join(claude, "skills/two/SKILL.md"))).toBe(true)
  })
  it("never replaces a file that is already in .agents", () => {
    put(agents, "skills/one/SKILL.md", "newer")
    const moves = InstallMigrate.moves(claude, agents, legacy(), sources)
    expect([...moves]).toEqual(["skills/one/mine.md"])
  })
  it("reads no manifest from a project that has none", () => {
    expect(InstallMigrate.read(claude, agents)).toBeNull()
    put(claude, InstallManifest.FILE, InstallManifest.text(legacy()))
    expect(InstallMigrate.read(claude, agents).version).toBe("0.7.0")
  })
})
