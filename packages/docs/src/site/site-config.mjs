import { existsSync, readFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"

export class SiteConfig {
  static OUT = "docs-site"
  static TONE_NAMES = ["amber", "blue", "green", "violet", "slate", "neutral"]
  static TONES = [
    ["server|node|route", "amber"],
    ["client|browser|hook|screen|component", "blue"],
    ["shared|pure", "green"],
    ["print|pdf|docx|export", "violet"],
    ["tool|eslint|test|dev|type", "slate"],
  ]
  static DEFAULTS = Object.freeze({
    name: null,
    out: SiteConfig.OUT,
    sourceBase: null,
    packages: [],
    linkRoots: [],
    requiredDirs: [],
    coverageNote: null,
    checkCommand: "house-docs check",
    tones: SiteConfig.TONES,
  })
  static TEXT = new Set(["name", "out", "sourceBase", "coverageNote", "checkCommand"])
  static PATHS = new Set(["packages", "linkRoots", "requiredDirs"])
  static EACH = "/*"
  static GLOB = /[*?[\]{}!]/
  static SCHEME = /^[a-z][a-z0-9+.-]*:\/\/?\S/i

  static path(entry) {
    return entry
      .replaceAll("\\", "/")
      .replace(/^(?:\.\/)+/, "")
      .replace(/\/+$/, "")
  }

  static text(key, given, where) {
    if (given === null && SiteConfig.DEFAULTS[key] === null) return null
    if (typeof given !== "string" || !given.trim()) {
      throw new Error(`${where}: \`docs.site.${key}\` must be a non-empty string`)
    }
    return given
  }

  static paths(key, given, where) {
    if (!Array.isArray(given) || given.some((item) => typeof item !== "string" || !item)) {
      throw new Error(`${where}: \`docs.site.${key}\` must be an array of non-empty strings`)
    }
    return given.map((item, index) => {
      const path = SiteConfig.path(item)
      if (!SiteConfig.inside(path)) {
        throw new Error(
          `${where}: \`docs.site.${key}[${index}]\` (${JSON.stringify(item)}) must be a folder ` +
            "inside the root",
        )
      }
      return path
    })
  }

  static inside(path) {
    return path !== "" && path !== "." && !path.startsWith("/") && !path.split("/").includes("..")
  }

  static packages(given, where) {
    const list = SiteConfig.paths("packages", given, where)
    list.forEach((pattern, index) => {
      const base = pattern.endsWith(SiteConfig.EACH)
        ? pattern.slice(0, -SiteConfig.EACH.length)
        : pattern
      if (SiteConfig.GLOB.test(base)) {
        throw new Error(
          `${where}: \`docs.site.packages[${index}]\` (${JSON.stringify(given[index])}) is a ` +
            "package folder (packages/web) or every folder of one (packages/*); no other glob",
        )
      }
    })
    if (new Set(list).size !== list.length) {
      throw new Error(`${where}: \`docs.site.packages\` lists one entry twice`)
    }
    return list
  }

  static out(given, where) {
    const text = SiteConfig.text("out", given, where)
    const path = SiteConfig.path(text)
    if (!SiteConfig.inside(path)) {
      throw new Error(
        `${where}: \`docs.site.out\` (${JSON.stringify(text)}) must be a folder inside the root`,
      )
    }
    return path
  }

  static sourceBase(given, where) {
    if (given === null) return null
    const text = SiteConfig.text("sourceBase", given, where)
    if (!SiteConfig.SCHEME.test(text)) {
      throw new Error(
        `${where}: \`docs.site.sourceBase\` (${JSON.stringify(text)}) must be a URL ` +
          "(https://host/repo/blob/main)",
      )
    }
    return text
  }

  static tones(given, where) {
    const bad = () =>
      new Error(
        `${where}: \`docs.site.tones\` is a list of [pattern, tone] pairs; a tone is one of ` +
          SiteConfig.TONE_NAMES.join(", "),
      )
    if (!Array.isArray(given)) throw bad()
    return given.map((pair) => {
      if (!Array.isArray(pair) || pair.length !== 2) throw bad()
      const [pattern, tone] = pair
      if (!SiteConfig.TONE_NAMES.includes(tone)) throw bad()
      if (pattern instanceof RegExp) return [pattern, tone]
      if (typeof pattern !== "string" || !pattern) throw bad()
      return [new RegExp(pattern, "i"), tone]
    })
  }

  static normalize(given, where = "house config") {
    const site = given ?? {}
    if (site === null || typeof site !== "object" || Array.isArray(site)) {
      throw new Error(`${where}: \`docs.site\` must be an object`)
    }
    for (const key of Object.keys(site)) {
      if (!Object.hasOwn(SiteConfig.DEFAULTS, key)) {
        throw new Error(`${where}: unknown key \`docs.site.${key}\``)
      }
    }
    const config = {}
    for (const [key, fallback] of Object.entries(SiteConfig.DEFAULTS)) {
      const value = site[key] === undefined ? fallback : site[key]
      if (key === "tones") config[key] = SiteConfig.tones(value, where)
      else if (key === "packages") config[key] = SiteConfig.packages(value, where)
      else if (key === "out") config[key] = SiteConfig.out(value, where)
      else if (key === "sourceBase") config[key] = SiteConfig.sourceBase(value, where)
      else if (SiteConfig.PATHS.has(key)) config[key] = SiteConfig.paths(key, value, where)
      else config[key] = SiteConfig.text(key, value, where)
    }
    return config
  }

  static manifestName(root) {
    const file = join(root, "package.json")
    if (!existsSync(file)) return null
    const manifest = JSON.parse(readFileSync(file, "utf8"))
    return manifest && typeof manifest.name === "string" && manifest.name ? manifest.name : null
  }

  static resolve(root, site) {
    return { ...site, name: site.name ?? SiteConfig.manifestName(root) ?? basename(resolve(root)) }
  }
}
