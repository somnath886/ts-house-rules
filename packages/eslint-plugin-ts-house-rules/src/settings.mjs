export class HouseSettings {
  static KEYS = [
    "root",
    "presets",
    "baseline",
    "roots",
    "testedRoots",
    "commentRoots",
    "privateDirs",
    "skipDirs",
    "testExtensions",
    "orphanTests",
    "aliases",
    "naming",
    "privateFolders",
    "libLayout",
    "suppressionPrefix",
    "suppressible",
  ]

  static PASSTHROUGH_KEYS = ["docs", "commitHygiene"]

  static NAMING_LISTS = ["qualifiers", "reserved", "dirPatterns", "generated"]

  static NAMING_KEYS = ["componentCase", ...HouseSettings.NAMING_LISTS, "replace"]

  static ORPHAN_TESTS = ["free", "listed", "exact"]

  static CONFIG_LABEL = "house config"

  static OPTIONS_LABEL = "house rule options"

  static CORE = {
    roots: [],
    testedRoots: [],
    privateDirs: [],
    skipDirs: ["node_modules", "dist", "build", "coverage", "__snapshots__"],
    testExtensions: [],
    orphanTests: "free",
    aliases: {},
    naming: {
      componentCase: "pascal",
      qualifiers: ["test", "d"],
      reserved: [{ stems: ["index"] }],
      dirPatterns: ["^__[a-z0-9]+(?:-[a-z0-9]+)*__$"],
      generated: [],
    },
    privateFolders: [],
    libLayout: false,
    suppressionPrefix: "house/",
    suppressible: ["house/no-raw-html"],
  }

  static DEFAULT_ROOTS = ["src"]

  static DEFAULT_TEST_EXTENSIONS = [
    ".test.ts",
    ".test.tsx",
    ".test.mts",
    ".test.js",
    ".test.jsx",
    ".test.mjs",
  ]

  static LAYER_ORDER = ["base", "library", "next", "vite", "shadcn"]

  static REPLACED_BY_CONFIG = new Set([
    "roots",
    "testedRoots",
    "commentRoots",
    "skipDirs",
    "testExtensions",
    "privateFolders",
    "suppressionPrefix",
    "suppressible",
  ])

  static cache = new Map()

  static isPlain(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
  }

  static unique(values) {
    const seen = new Set()
    return values.filter((value) => {
      const key = JSON.stringify(value)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  static merge(base, layer, replace = new Set()) {
    const out = { ...base }
    for (const [key, value] of Object.entries(layer ?? {})) {
      const current = out[key]
      if (Array.isArray(value)) {
        out[key] =
          Array.isArray(current) && !replace.has(key)
            ? HouseSettings.unique([...current, ...value])
            : [...value]
      } else if (HouseSettings.isPlain(value)) {
        out[key] = HouseSettings.merge(HouseSettings.isPlain(current) ? current : {}, value)
      } else if (value !== undefined) {
        out[key] = value
      }
    }
    return out
  }

  static rank(name) {
    const index = HouseSettings.LAYER_ORDER.indexOf(name)
    return index < 0 ? HouseSettings.LAYER_ORDER.length : index
  }

  static isPrefix(value) {
    return (
      typeof value === "string" ||
      (Array.isArray(value) && value.every((entry) => typeof entry === "string"))
    )
  }

  static validate(value, label, keys) {
    if (!HouseSettings.isPlain(value)) {
      throw new TypeError(`${label}: expected an object`)
    }
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) throw new TypeError(`${label}: unknown key "${key}"`)
    }
    if (value.naming !== undefined) {
      if (!HouseSettings.isPlain(value.naming)) {
        throw new TypeError(`${label}: "naming" must be an object`)
      }
      for (const key of Object.keys(value.naming)) {
        if (!HouseSettings.NAMING_KEYS.includes(key)) {
          throw new TypeError(`${label}: unknown key "naming.${key}"`)
        }
      }
      const replace = value.naming.replace ?? []
      const lists = HouseSettings.NAMING_LISTS
      if (!Array.isArray(replace) || replace.some((name) => !lists.includes(name))) {
        throw new TypeError(
          `${label}: "naming.replace" lists any of ${lists.map((name) => `"${name}"`).join(", ")}`,
        )
      }
    }
    const modes = HouseSettings.ORPHAN_TESTS
    if (value.orphanTests !== undefined && !modes.includes(value.orphanTests)) {
      throw new TypeError(
        `${label}: "orphanTests" is one of ${modes.map((mode) => `"${mode}"`).join(", ")}`,
      )
    }
    if (value.suppressionPrefix !== undefined && !HouseSettings.isPrefix(value.suppressionPrefix)) {
      throw new TypeError(`${label}: "suppressionPrefix" is a string or a list of strings`)
    }
    return value
  }

  static define(config) {
    return HouseSettings.validate(config, HouseSettings.CONFIG_LABEL, [
      ...HouseSettings.KEYS,
      ...HouseSettings.PASSTHROUGH_KEYS,
    ])
  }

  static options(options) {
    return HouseSettings.validate(options, HouseSettings.OPTIONS_LABEL, HouseSettings.KEYS)
  }

  static layered(layers = {}) {
    const names = Object.keys(layers).sort(
      (a, b) => HouseSettings.rank(a) - HouseSettings.rank(b) || a.localeCompare(b),
    )
    let merged = HouseSettings.merge({}, HouseSettings.CORE)
    for (const name of names) merged = HouseSettings.merge(merged, layers[name])
    if (merged.roots.length === 0) merged.roots = [...HouseSettings.DEFAULT_ROOTS]
    if (merged.testedRoots.length === 0) merged.testedRoots = [...HouseSettings.DEFAULT_ROOTS]
    if (merged.testExtensions.length === 0) {
      merged.testExtensions = [...HouseSettings.DEFAULT_TEST_EXTENSIONS]
    }
    return merged
  }

  static own(config) {
    return Object.fromEntries(
      Object.entries(config).filter(([key]) => !HouseSettings.PASSTHROUGH_KEYS.includes(key)),
    )
  }

  static apply(base, layer) {
    const merged = HouseSettings.merge(base, layer, HouseSettings.REPLACED_BY_CONFIG)
    const naming = HouseSettings.isPlain(layer.naming) ? layer.naming : {}
    const replace = Array.isArray(naming.replace) ? naming.replace : []
    for (const name of replace) {
      if (!HouseSettings.NAMING_LISTS.includes(name)) continue
      merged.naming[name] = Array.isArray(naming[name]) ? [...naming[name]] : []
    }
    return merged
  }

  static resolve({ layers = {}, config = {}, options = {} } = {}) {
    const key = JSON.stringify([layers, config, options])
    const cached = HouseSettings.cache.get(key)
    if (cached) return cached
    const merged = HouseSettings.apply(
      HouseSettings.apply(HouseSettings.layered(layers), HouseSettings.own(config)),
      HouseSettings.options(options),
    )
    const resolved = HouseSettings.normalize(merged)
    HouseSettings.cache.set(key, resolved)
    return resolved
  }

  static normalize(merged) {
    const layout = merged.libLayout
    const enabled =
      HouseSettings.isPlain(layout) &&
      typeof layout.dir === "string" &&
      HouseSettings.isPlain(layout.layers) &&
      Object.keys(layout.layers).length > 0
    return {
      ...merged,
      commentRoots: Array.isArray(merged.commentRoots) ? merged.commentRoots : merged.roots,
      orphanTests: HouseSettings.ORPHAN_TESTS.includes(merged.orphanTests)
        ? merged.orphanTests
        : HouseSettings.ORPHAN_TESTS[0],
      naming: {
        ...merged.naming,
        dirRegexes: merged.naming.dirPatterns.map((source) => new RegExp(source)),
      },
      privateFolders: merged.privateFolders.map((entry) => ({
        ...entry,
        regex: new RegExp(entry.pattern),
      })),
      libLayout: enabled
        ? { dir: layout.dir, layers: layout.layers, allow: layout.allow ?? [] }
        : null,
    }
  }
}

export const defineHouseConfig = HouseSettings.define
