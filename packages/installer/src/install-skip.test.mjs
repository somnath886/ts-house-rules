import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { InstallSkip } from "./install-skip.mjs"

let source
beforeEach(() => {
  source = mkdtempSync(join(tmpdir(), "install-skip-"))
  for (const name of ["write-tests", "a11y-audit"]) {
    mkdirSync(join(source, "skills", name), { recursive: true })
    writeFileSync(join(source, "skills", name, "SKILL.md"), name)
  }
  writeFileSync(join(source, "skills", "README.md"), "not a skill")
  mkdirSync(join(source, "agents"))
  writeFileSync(join(source, "agents", "code-writer.md"), "code-writer")
})
afterEach(() => rmSync(source, { recursive: true, force: true }))

const available = () => InstallSkip.available(source)

describe("InstallSkip", () => {
  it("parse splits on commas and spaces, lower-cases and drops repeats", () => {
    expect(InstallSkip.parse("A11y-Audit, write-tests  a11y-audit,")).toEqual([
      "a11y-audit",
      "write-tests",
    ])
    expect(InstallSkip.parse("")).toEqual([])
  })
  it("available lists the skill folders, the agents, the stack layers and the optional rules", () => {
    expect(available()).toEqual({
      skills: ["a11y-audit", "write-tests"],
      agents: ["code-writer"],
      layers: ["house-next", "house-vite", "house-shadcn", "house-library", "house-agents"],
    })
    expect(InstallSkip.available(join(source, "missing")).skills).toEqual([])
  })
  it("nameOf, isMandatory and isSkippable read a shipped path", () => {
    expect(InstallSkip.nameOf("skills/write-tests/ref/a.md")).toBe("write-tests")
    expect(InstallSkip.nameOf("rules/house-next.md")).toBe("house-next")
    expect(InstallSkip.nameOf("agents/code-writer.md")).toBe("code-writer")
    expect(InstallSkip.nameOf("hooks/commit-hygiene.mjs")).toBe("commit-hygiene")
    expect(InstallSkip.isMandatory("rules/house-core.md")).toBe(true)
    expect(InstallSkip.isMandatory("rules/house-security.md")).toBe(true)
    expect(InstallSkip.isMandatory("rules/house-next.md")).toBe(false)
    expect(InstallSkip.isMandatory("skills/house-core/SKILL.md")).toBe(false)
    expect(InstallSkip.isSkippable("skills/write-tests/SKILL.md")).toBe(true)
    expect(InstallSkip.isSkippable("rules/house-vite.md")).toBe(true)
    expect(InstallSkip.isSkippable("agents/code-writer.md")).toBe(true)
    expect(InstallSkip.isSkippable("rules/house-agents.md")).toBe(true)
    expect(InstallSkip.isMandatory("rules/house-agents.md")).toBe(false)
    expect(InstallSkip.isSkippable("rules/house-core.md")).toBe(false)
    expect(InstallSkip.isSkippable("hooks/commit-hygiene.mjs")).toBe(false)
  })
  it("checkSkip accepts skills and layers, and refuses the mandatory rules and unknown names", () => {
    expect(InstallSkip.checkSkip(["write-tests", "house-vite"], available())).toEqual([
      "write-tests",
      "house-vite",
    ])
    expect(InstallSkip.checkSkip(["code-writer", "house-agents"], available())).toEqual([
      "code-writer",
      "house-agents",
    ])
    expect(() => InstallSkip.checkSkip(["house-core"], available())).toThrow(
      "house-core cannot be skipped: house-core and house-security are part of every install",
    )
    expect(() => InstallSkip.checkSkip(["commit-hygiene"], available())).toThrow("--skip: unknown")
    expect(() => InstallSkip.checkSkip(["all"], available())).toThrow("--skip: unknown")
  })
  it("checkRestore also accepts all and the mandatory rules, and no longer the shelved hook", () => {
    const names = ["all", "house-core", "a11y-audit", "house-next"]
    expect(InstallSkip.checkRestore(names, available())).toEqual(names)
    expect(() => InstallSkip.checkRestore(["commit-hygiene"], available())).toThrow(
      "--restore: unknown skill, agent or rule layer: commit-hygiene",
    )
    expect(() => InstallSkip.checkRestore(["nope"], available())).toThrow(
      "--restore: unknown skill, agent or rule layer: nope",
    )
    expect(InstallSkip.checkRestore(["code-writer"], available())).toEqual(["code-writer"])
    expect(InstallSkip.checkRestore(["retired"], available(), ["retired", "a11y-audit"])).toEqual([
      "retired",
    ])
  })
  it("merge adds, removes the restored names, and all clears the list", () => {
    expect(InstallSkip.merge(["b"], ["a", "b"], [])).toEqual(["a", "b"])
    expect(InstallSkip.merge(["a", "b", "c"], [], ["b"])).toEqual(["a", "c"])
    expect(InstallSkip.merge(["a", "b"], ["c"], ["all"])).toEqual(["c"])
  })
  it("restores matches a path by its name, or everything for all", () => {
    expect(InstallSkip.restores(["write-tests"], "skills/write-tests/SKILL.md")).toBe(true)
    expect(InstallSkip.restores(["write-tests"], "skills/a11y-audit/SKILL.md")).toBe(false)
    expect(InstallSkip.restores(["all"], "rules/house-next.md")).toBe(true)
    expect(InstallSkip.restores([], "rules/house-next.md")).toBe(false)
  })
  it("filter drops the skipped skills and layers and never the mandatory rules or the hook", () => {
    const sources = new Map([
      ["rules/house-core.md", "core"],
      ["rules/house-next.md", "next"],
      ["skills/write-tests/SKILL.md", "w"],
      ["skills/a11y-audit/SKILL.md", "a"],
      ["hooks/commit-hygiene.mjs", "hook"],
    ])
    const skip = ["house-next", "write-tests", "house-core", "commit-hygiene"]
    expect([...InstallSkip.filter(sources, skip).keys()]).toEqual([
      "rules/house-core.md",
      "skills/a11y-audit/SKILL.md",
      "hooks/commit-hygiene.mjs",
    ])
    expect(InstallSkip.filter(sources, []).size).toBe(5)
  })
  it("names lists each path's name once, sorted", () => {
    expect(
      InstallSkip.names(["skills/b/SKILL.md", "skills/b/x.md", "rules/house-next.md"]),
    ).toEqual(["b", "house-next"])
  })
})
