import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

export class DocsConfig {
  static FILES = ["house.config.mjs", "house.config.js"]
  static PACKAGE_KEY = "house"
  static DOCS_KEY = "docs"
  static DEFAULTS = Object.freeze({
    roots: ["."],
    requireDocs: null,
    guides: ["docs"],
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
  })
  static PATHS = new Set(["roots", "requireDocs", "guides", "privateDirs"])

  static async load(root) {
    const { origin, value } = await DocsConfig.read(root)
    return DocsConfig.from(value, origin)
  }

  static async read(root) {
    for (const name of DocsConfig.FILES) {
      const file = join(root, name)
      if (!existsSync(file)) continue
      const module = await import(pathToFileURL(file).href)
      return { origin: name, value: module.default ?? module }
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
      if (!Object.hasOwn(DocsConfig.DEFAULTS, key)) {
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
      config[key] = DocsConfig.clean(key, given)
    }
    config.requireDocs ??= config.roots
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
