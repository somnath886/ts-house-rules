export class HouseSettings {
  static KEYS = [
    "root",
    "presets",
    "baseline",
    "roots",
    "testedRoots",
    "privateDirs",
    "skipDirs",
    "testExtensions",
    "aliases",
    "naming",
    "privateFolders",
    "libLayout",
    "suppressionPrefix",
  ]

  static PASSTHROUGH_KEYS = ["docs", "commitHygiene"]

  static NAMING_KEYS = ["componentCase", "qualifiers", "reserved", "dirPatterns", "generated"]

  static CORE = {
    roots: [],
    testedRoots: [],
    privateDirs: [],
    skipDirs: ["node_modules", "dist", "build", "coverage", "__snapshots__"],
    testExtensions: [],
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

  static REPLACED_BY_CONFIG = new Set(["roots", "testedRoots", "testExtensions", "privateFolders"])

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

  static define(config) {
    if (!HouseSettings.isPlain(config)) {
      throw new TypeError("house config: expected an object")
    }
    for (const key of Object.keys(config)) {
      if (!HouseSettings.KEYS.includes(key) && !HouseSettings.PASSTHROUGH_KEYS.includes(key)) {
        throw new TypeError(`house config: unknown key "${key}"`)
      }
    }
    if (config.naming !== undefined) {
      if (!HouseSettings.isPlain(config.naming)) {
        throw new TypeError('house config: "naming" must be an object')
      }
      for (const key of Object.keys(config.naming)) {
        if (!HouseSettings.NAMING_KEYS.includes(key)) {
          throw new TypeError(`house config: unknown key "naming.${key}"`)
        }
      }
    }
    return config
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

  static resolve({ layers = {}, config = {}, options = {} } = {}) {
    const key = JSON.stringify([layers, config, options])
    const cached = HouseSettings.cache.get(key)
    if (cached) return cached
    const replace = HouseSettings.REPLACED_BY_CONFIG
    const merged = HouseSettings.merge(
      HouseSettings.merge(HouseSettings.layered(layers), HouseSettings.own(config), replace),
      options,
      replace,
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
