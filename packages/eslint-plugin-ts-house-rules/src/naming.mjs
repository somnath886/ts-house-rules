import path from "node:path"
import { HousePaths } from "./paths.mjs"
import { HouseScope } from "./scope.mjs"

export class HouseNaming {
  static KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

  static PASCAL = /^[A-Z][A-Za-z0-9]*$/

  static parts(fileName) {
    const name = path.posix.basename(fileName)
    const pieces = name.split(".")
    if (pieces.length < 2) return { base: name, suffixes: [], ext: "" }
    return { base: pieces[0], suffixes: pieces.slice(1, -1), ext: `.${pieces.at(-1)}` }
  }

  static isCode(fileName) {
    return HouseScope.SOURCE_EXTENSIONS.includes(HouseNaming.parts(fileName).ext)
  }

  static isTest(fileName) {
    return HouseNaming.parts(fileName).suffixes.includes("test")
  }

  static isConfig(fileName) {
    return HouseNaming.parts(fileName).suffixes.at(-1) === "config"
  }

  static patterns(value) {
    if (value === undefined || value === null) return []
    return Array.isArray(value) ? value : [value]
  }

  static placed(dir, entry) {
    const under = HouseNaming.patterns(entry.under)
    const at = HouseNaming.patterns(entry.at)
    if (under.length === 0 && at.length === 0) return true
    return (
      under.some((pattern) => HousePaths.within(dir, pattern)) ||
      at.some((pattern) => HousePaths.matches(dir, pattern))
    )
  }

  static isReserved(rel, naming, component = false) {
    const name = path.posix.basename(rel)
    const { base } = HouseNaming.parts(rel)
    const dir = path.posix.dirname(rel)
    return naming.reserved.some((entry) => {
      if (entry.entry && component) return false
      if (!HouseNaming.placed(dir, entry)) return false
      if (entry.stems && entry.stems.includes(base)) return true
      return Boolean(entry.files && entry.files.some((glob) => HousePaths.nameMatches(name, glob)))
    })
  }

  static dirOk(segment, naming) {
    return HouseNaming.KEBAB.test(segment) || naming.dirRegexes.some((regex) => regex.test(segment))
  }

  static badDirs(rel, naming) {
    return path.posix
      .dirname(rel)
      .split("/")
      .filter((segment) => segment !== "." && !HouseNaming.dirOk(segment, naming))
  }

  static fileProblem(rel, component, naming) {
    const { base, suffixes } = HouseNaming.parts(rel)
    if (HouseNaming.isConfig(rel)) return HouseNaming.KEBAB.test(base) ? null : "kebab"
    if (HouseNaming.isTest(rel)) {
      const qualifiers = suffixes.slice(0, suffixes.indexOf("test"))
      if (!qualifiers.every((word) => HouseNaming.KEBAB.test(word))) return "suffix"
    } else if (suffixes.some((suffix) => !naming.qualifiers.includes(suffix))) {
      return "suffix"
    }
    if (HouseNaming.isReserved(rel, naming, component)) return null
    const pascal = HouseNaming.PASCAL.test(base)
    const kebab = HouseNaming.KEBAB.test(base)
    if (!HouseNaming.isCode(rel) || HouseNaming.isTest(rel)) return pascal || kebab ? null : "case"
    if (component && naming.componentCase === "pascal") return pascal ? null : "pascal"
    return kebab ? null : "kebab"
  }

  static kebab(name) {
    return name
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
      .replace(/[_\s]+/g, "-")
      .toLowerCase()
  }

  static pascal(name) {
    return name
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join("")
  }

  static renamed(rel, problem) {
    const name = path.posix.basename(rel)
    const { base } = HouseNaming.parts(rel)
    const next = problem === "pascal" ? HouseNaming.pascal(base) : HouseNaming.kebab(base)
    return `${next}${name.slice(base.length)}`
  }

  static generatedBy(rel, naming) {
    const dir = path.posix.dirname(rel)
    const entry = naming.generated.find((candidate) => HousePaths.within(dir, candidate.under))
    return entry ? entry.tool : null
  }
}
