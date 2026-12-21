import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallGitignore } from "./install-gitignore.mjs"

const PATHS = [
  ".claude/rules/house-core.md",
  ".claude/skills/one/SKILL.md",
  ".claude/hooks/commit-hygiene.mjs",
  ".claude/settings.json",
  ".claude/ts-house-rules.json",
]

let root
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-gitignore-"))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

const repo = (gitignore) => {
  execFileSync("git", ["init", "-q"], { cwd: root })
  writeFileSync(join(root, ".gitignore"), gitignore)
}

describe("InstallGitignore.check", () => {
  it("is null outside a git repository and empty for no paths", () => {
    expect(InstallGitignore.check(root, PATHS)).toBeNull()
    expect(InstallGitignore.check(root, [])).toEqual([])
  })
  it("is empty when nothing is ignored", () => {
    repo("node_modules/\n.claude/settings.local.json\n")
    expect(InstallGitignore.check(root, PATHS)).toEqual([])
  })
  it("finds what /.claude/* ignores past the rules and skills negations", () => {
    repo("/.claude/*\n!/.claude/rules/\n!/.claude/skills/\n")
    const ignored = InstallGitignore.check(root, PATHS)
    expect(ignored.map((entry) => entry.path)).toEqual([
      ".claude/hooks/commit-hygiene.mjs",
      ".claude/settings.json",
      ".claude/ts-house-rules.json",
    ])
    expect(ignored[0]).toEqual({
      path: ".claude/hooks/commit-hygiene.mjs",
      source: ".gitignore",
      line: 1,
      pattern: "/.claude/*",
    })
    expect(InstallGitignore.advice(ignored)).toEqual([
      "then add to .gitignore:",
      "  !/.claude/hooks/",
      "  !/.claude/settings.json",
      "  !/.claude/ts-house-rules.json",
    ])
  })
  it("asks to replace a rule that ignores the whole folder", () => {
    repo("dist\n.claude/\n")
    const ignored = InstallGitignore.check(root, PATHS)
    expect(ignored).toHaveLength(5)
    expect(InstallGitignore.advice(ignored)).toEqual([
      "first replace the rule .gitignore:2: .claude/ with /.claude/*",
      "then add to .gitignore:",
      "  !/.claude/rules/",
      "  !/.claude/skills/",
      "  !/.claude/hooks/",
      "  !/.claude/settings.json",
      "  !/.claude/ts-house-rules.json",
    ])
  })
  it("never runs the repository's fsmonitor", () => {
    repo("/.claude/*\n")
    const marker = join(root, "marker")
    const script = join(root, "fsm.sh")
    writeFileSync(script, `#!/bin/sh\necho ran >> '${marker}'\n`, { mode: 0o755 })
    execFileSync("git", ["config", "core.fsmonitor", script], { cwd: root })
    expect(InstallGitignore.check(root, PATHS)).toHaveLength(5)
    expect(() => execFileSync("test", ["-e", marker])).toThrow()
  })
})

describe("InstallGitignore helpers", () => {
  it("parse skips negated matches", () => {
    const output = [".gitignore", "2", "!/.claude/rules/", ".claude/rules/a.md", ""].join("\0")
    expect(InstallGitignore.parse(output)).toEqual([])
  })
  it("wholeDir knows the patterns that exclude the folder itself", () => {
    for (const pattern of [
      ".agents/",
      "/.agents",
      ".claude",
      ".claude/",
      "/.claude",
      "/.claude/",
      "**/.claude",
    ]) {
      expect(InstallGitignore.wholeDir(pattern)).toBe(true)
    }
    for (const pattern of ["/.claude/*", ".claude/hooks/", "*.json"]) {
      expect(InstallGitignore.wholeDir(pattern)).toBe(false)
    }
  })
  it("negation names the top folder or file under .claude", () => {
    expect(InstallGitignore.negation(".claude/skills/a/ref/b.md")).toBe("!/.claude/skills/")
    expect(InstallGitignore.negation(".claude/settings.json")).toBe("!/.claude/settings.json")
  })
  it("replacement keeps the folder the rule names", () => {
    expect(InstallGitignore.replacement(".agents/")).toBe("/.agents/*")
    expect(InstallGitignore.replacement("**/.claude")).toBe("/.claude/*")
  })
  it("advice is empty when nothing is ignored", () => {
    expect(InstallGitignore.advice([])).toEqual([])
  })
})

describe("InstallGitignore.plan and apply", () => {
  const entry = (path, pattern, line, source = ".gitignore") => ({ path, source, line, pattern })

  it("appends the negations that are missing and changes nothing else", () => {
    const text = "node_modules\n/.claude/*\n!/.claude/rules/\n"
    const plan = InstallGitignore.plan(text, [
      entry(".claude/hooks/commit-hygiene.mjs", "/.claude/*", 2),
      entry(".claude/settings.json", "/.claude/*", 2),
      entry(".claude/rules/house-core.md", "/.claude/*", 2),
    ])
    expect(plan).toEqual({
      text: `${text}!/.claude/hooks/\n!/.claude/settings.json\n`,
      replaced: [],
      added: ["!/.claude/hooks/", "!/.claude/settings.json"],
      manual: [],
    })
    expect(InstallGitignore.plan(text, []).text).toBe(text)
  })
  it("replaces a whole-folder rule of this .gitignore and leaves one from another file", () => {
    const plan = InstallGitignore.plan("dist\r\n.claude/\r\nout", [
      entry(".claude/settings.json", ".claude/", 2),
      entry(".claude/hooks/commit-hygiene.mjs", ".claude/", 2),
      entry(".claude/ts-house-rules.json", ".claude", 4, "../.gitignore"),
    ])
    expect(plan.text).toBe(
      "dist\r\n/.claude/*\r\nout\r\n!/.claude/settings.json\r\n!/.claude/hooks/\r\n" +
        "!/.claude/ts-house-rules.json\r\n",
    )
    expect(plan.replaced).toEqual([".gitignore:2: .claude/ with /.claude/*"])
    expect(plan.manual).toEqual(["../.gitignore:4: .claude with /.claude/*"])
  })
  it("apply writes the file once, makes the files committable and is a no-op afterwards", () => {
    repo("/.claude/*\n!/.claude/rules/\n")
    const first = InstallGitignore.apply(root, InstallGitignore.check(root, PATHS))
    expect(first.added).toEqual([
      "!/.claude/skills/",
      "!/.claude/hooks/",
      "!/.claude/settings.json",
      "!/.claude/ts-house-rules.json",
    ])
    expect(InstallGitignore.check(root, PATHS)).toEqual([])
    const text = readFileSync(join(root, ".gitignore"), "utf8")
    const again = InstallGitignore.apply(root, InstallGitignore.check(root, PATHS))
    expect(again.added).toEqual([])
    expect(readFileSync(join(root, ".gitignore"), "utf8")).toBe(text)
  })
  it("changes says whether apply would write, and apply never writes through a symlink", () => {
    repo("/.claude/*\n")
    const ignored = InstallGitignore.check(root, PATHS)
    expect(InstallGitignore.changes(root, ignored)).toBe(true)
    expect(InstallGitignore.changes(root, [])).toBe(false)
    const target = join(root, "target")
    writeFileSync(target, "mine\n")
    rmSync(join(root, ".gitignore"))
    symlinkSync(target, join(root, ".gitignore"))
    expect(() => InstallGitignore.apply(root, ignored)).toThrow(/^refused \(symlink\): \.gitignore/)
    expect(readFileSync(target, "utf8")).toBe("mine\n")
  })
  it("apply fixes a .claude/ rule and creates no file when nothing is ignored", () => {
    repo(".claude/\n")
    InstallGitignore.apply(root, InstallGitignore.check(root, PATHS))
    expect(InstallGitignore.check(root, PATHS)).toEqual([])
    expect(InstallGitignore.check(root, [".claude/settings.local.json"])).toHaveLength(1)
    rmSync(join(root, ".gitignore"))
    InstallGitignore.apply(root, [])
    expect(existsSync(join(root, ".gitignore"))).toBe(false)
  })
})
