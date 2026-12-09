import { existsSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsProfile } from "./docs-profile.mjs"
import { DocsRoutes } from "./docs-routes.mjs"
import { NextPageExtensions } from "./next-page-extensions.mjs"
import { SiteConfig } from "./site/site-config.mjs"

export class DocsConfig {
  static FILES = ["house.config.mjs", "house.config.js"]
  static PACKAGE_KEY = "house"
  static DOCS_KEY = "docs"
  static DEFAULTS = Object.freeze({
    roots: ["."],
    requireDocs: null,
    guides: ["docs"],
    orphanDirs: [],
    skipDirs: [
      "node_modules",
      "dist",
      "build",
      "coverage",
      "out",
      "public",
      "vendor",
      "__snapshots__",
      "__fixtures__",
    ],
    privateDirs: [],
    ignore: ["*.config.*"],
    barrels: ["index"],
    extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
    testInfixes: [".test", ".spec"],
    standalone: ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "LICENSE.md"],
    languages: ["ts", "tsx", "mts", "cts", "typescript", "js", "jsx", "mjs", "cjs", "javascript"],
    baseline: "house-docs-baseline.json",
    baselineRules: DocsFindings.RULES,
    barrelRules: DocsFindings.BARREL_RULES,
  })
  static RULE_KEYS = new Map([
    ["baselineRules", DocsFindings.RULES],
    ["barrelRules", DocsFindings.DOC_RULES],
  ])
  static PATHS = new Set(["roots", "requireDocs", "guides", "orphanDirs", "privateDirs"])
  static SHAPED = new Map([
    ["format", DocsProfile.normalize],
    ["routes", DocsRoutes.normalize],
    ["next", NextPageExtensions.normalize],
    ["site", SiteConfig.normalize],
  ])

  static async load(root, file = null) {
    const { origin, value } = await DocsConfig.read(root, file)
    return DocsConfig.from(value, origin)
  }

  static async importFile(file) {
    const module = await import(pathToFileURL(file).href)
    return module.default ?? module
  }

  static async read(root, file = null) {
    if (file) {
      const path = resolve(root, file)
      if (!existsSync(path)) throw new Error(`house config not found: ${path}`)
      return { origin: relative(root, path) || path, value: await DocsConfig.importFile(path) }
    }
    for (const name of DocsConfig.FILES) {
      const file = join(root, name)
      if (!existsSync(file)) continue
      return { origin: name, value: await DocsConfig.importFile(file) }
    }
    const manifest = join(root, "package.json")
    if (existsSync(manifest)) {
      const parsed = JSON.parse(readFileSync(manifest, "utf8"))
      if (parsed && typeof parsed === "object" && parsed[DocsConfig.PACKAGE_KEY] !== undefined) {
        return { origin: `package.json#${DocsConfig.PACKAGE_KEY}`, value: parsed.house }
      }
    }
    return { origin: null, value: {} }
  }

  static isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
  }

  static from(value, origin = null) {
    const where = origin ?? "house config"
    if (!DocsConfig.isObject(value)) throw new Error(`${where}: must export an object`)
    const docs = value[DocsConfig.DOCS_KEY] ?? {}
    if (!DocsConfig.isObject(docs)) throw new Error(`${where}: \`docs\` must be an object`)
    return DocsConfig.normalize(docs, where)
  }

  static normalize(docs, where = "house config") {
    const config = {}
    for (const key of Object.keys(docs)) {
      if (!Object.hasOwn(DocsConfig.DEFAULTS, key) && !DocsConfig.SHAPED.has(key)) {
        throw new Error(`${where}: unknown key \`docs.${key}\``)
      }
    }
    for (const [key, fallback] of Object.entries(DocsConfig.DEFAULTS)) {
      const given = docs[key]
      if (given === undefined || (given === null && fallback === null)) {
        config[key] = fallback === null ? null : DocsConfig.clean(key, fallback)
        continue
      }
      if (key === "baseline") {
        if (typeof given !== "string" || !given.trim()) {
          throw new Error(`${where}: \`docs.baseline\` must be a non-empty string`)
        }
        config[key] = given
        continue
      }
      if (!Array.isArray(given) || given.some((item) => typeof item !== "string" || !item)) {
        throw new Error(`${where}: \`docs.${key}\` must be an array of non-empty strings`)
      }
      if (key === "extensions" && given.some((item) => !item.startsWith("."))) {
        throw new Error(`${where}: every \`docs.extensions\` entry starts with a dot`)
      }
      const rules = DocsConfig.RULE_KEYS.get(key)
      const unknown = rules ? given.filter((item) => !rules.includes(item)) : []
      if (unknown.length) {
        throw new Error(
          `${where}: \`docs.${key}\` takes only ${rules.join(", ")}; not ${unknown.join(", ")}`,
        )
      }
      config[key] = DocsConfig.clean(key, given)
    }
    config.requireDocs ??= config.roots
    for (const [key, shape] of DocsConfig.SHAPED) config[key] = shape(docs[key], where)
    NextPageExtensions.requireRoutes(config.next, config.routes, where)
    return config
  }

  static clean(key, list) {
    if (key === "baseline") return list
    if (key === "languages") return list.map((item) => item.toLowerCase())
    if (DocsConfig.PATHS.has(key)) return list.map((item) => DocsConfig.path(item))
    return [...list]
  }

  static path(entry) {
    const trimmed = entry
      .replaceAll("\\", "/")
      .replace(/^(?:\.\/)+/, "")
      .replace(/\/+$/, "")
    return trimmed === "." ? "" : trimmed
  }
}
