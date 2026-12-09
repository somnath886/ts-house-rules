import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { InstallPlan } from "./install-plan.mjs"
import { InstallStacks } from "./install-stacks.mjs"

export class InstallSkip {
  static MANDATORY = ["house-core", "house-security"]

  static OPTIONAL_RULES = ["house-agents"]

  static HOOK = "commit-hygiene"

  static ALL = "all"

  static parse(text) {
    const names = text
      .split(/[\s,]+/)
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name.length > 0)
    return [...new Set(names)]
  }

  static available(sourceDir) {
    const dir = join(sourceDir, "skills")
    const skills = existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort()
      : []
    return {
      skills,
      agents: InstallPlan.agentNames(sourceDir),
      layers: [
        ...InstallStacks.ALL.map((stack) => `house-${stack}`),
        ...InstallSkip.OPTIONAL_RULES,
      ],
    }
  }

  static nameOf(path) {
    const [folder, first] = path.split("/")
    if (folder === "skills") return first
    if (folder === "rules" || folder === "agents") return first.replace(/\.md$/, "")
    return InstallSkip.HOOK
  }

  static isMandatory(path) {
    return path.startsWith("rules/") && InstallSkip.MANDATORY.includes(InstallSkip.nameOf(path))
  }

  static isSkippable(path) {
    return (
      path.startsWith("skills/") ||
      path.startsWith("agents/") ||
      (path.startsWith("rules/") && !InstallSkip.isMandatory(path))
    )
  }

  static checkSkip(names, available) {
    const mandatory = names.filter((name) => InstallSkip.MANDATORY.includes(name))
    if (mandatory.length > 0) {
      throw new Error(
        `${mandatory.join(", ")} cannot be skipped: ` +
          `${InstallSkip.MANDATORY.join(" and ")} are part of every install`,
      )
    }
    InstallSkip.checkKnown(
      names,
      [...available.layers, ...available.skills, ...(available.agents ?? [])],
      "--skip",
    )
    return names
  }

  static checkRestore(names, available, remembered = []) {
    const known = [
      InstallSkip.ALL,
      InstallSkip.HOOK,
      ...InstallSkip.MANDATORY,
      ...available.layers,
      ...available.skills,
      ...(available.agents ?? []),
      ...remembered.filter(
        (name) => !available.skills.includes(name) && !(available.agents ?? []).includes(name),
      ),
    ]
    InstallSkip.checkKnown(names, known, "--restore")
    return names
  }

  static checkKnown(names, known, flag) {
    const unknown = names.filter((name) => !known.includes(name))
    if (unknown.length === 0) return
    throw new Error(
      `${flag}: unknown skill, agent or rule layer: ${unknown.join(", ")} (expected ${known.join(", ")})`,
    )
  }

  static merge(previous, added, restored) {
    if (restored.includes(InstallSkip.ALL)) return [...new Set(added)].sort()
    const names = new Set([...previous, ...added])
    for (const name of restored) names.delete(name)
    return [...names].sort()
  }

  static restores(restored, path) {
    return restored.includes(InstallSkip.ALL) || restored.includes(InstallSkip.nameOf(path))
  }

  static filter(sources, skip) {
    const kept = new Map()
    for (const [path, text] of sources) {
      if (!InstallSkip.isSkippable(path) || !skip.includes(InstallSkip.nameOf(path))) {
        kept.set(path, text)
      }
    }
    return kept
  }

  static names(paths) {
    return [...new Set(paths.map((path) => InstallSkip.nameOf(path)))].sort()
  }
}
