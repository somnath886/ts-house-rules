export class HousePresets {
  static CODE_FILES = ["**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"]

  static NEXT_STEMS = [
    "page",
    "layout",
    "template",
    "loading",
    "error",
    "not-found",
    "global-error",
    "global-not-found",
    "default",
    "forbidden",
    "unauthorized",
    "route",
    "icon",
    "apple-icon",
    "opengraph-image",
    "twitter-image",
    "sitemap",
    "robots",
    "manifest",
  ]

  static LAYERS = {
    base: {},
    library: {
      roots: ["packages"],
      testedRoots: ["packages/*/src"],
    },
    next: {
      roots: ["app", "components", "lib", "hooks", "src"],
      testedRoots: ["lib", "hooks", "src/lib", "src/hooks"],
      skipDirs: [".next", "out"],
      aliases: { "@/": "" },
      naming: {
        reserved: [
          { under: "**/app", stems: HousePresets.NEXT_STEMS },
          {
            files: [
              "proxy.*",
              "middleware.*",
              "instrumentation.*",
              "instrumentation-client.*",
              "next-env.d.ts",
              "sentry.*",
            ],
          },
        ],
        dirPatterns: [
          "^\\[.+\\]$",
          "^\\(.+\\)$",
          "^_[a-z0-9]+(?:-[a-z0-9]+)*$",
          "^@[a-z0-9]+(?:-[a-z0-9]+)*$",
        ],
      },
      privateFolders: [{ pattern: "^_[a-z0-9]", under: "**/app" }],
      libLayout: {
        dir: "lib",
        layers: {
          server: ["server", "shared"],
          client: ["client", "shared"],
          shared: ["shared"],
        },
      },
    },
    vite: {
      roots: ["src"],
      testedRoots: ["src/lib", "src/hooks"],
      aliases: { "@/": "src" },
      naming: {
        reserved: [
          { files: ["main.tsx", "main.ts", "main.jsx", "main.js"], entry: true },
          { files: ["vite-env.d.ts"] },
        ],
      },
    },
    shadcn: {
      roots: ["components"],
      naming: { generated: [{ under: "**/components/ui", tool: "shadcn" }] },
      libLayout: { allow: ["utils.ts"] },
    },
  }

  static RULES = {
    base: ["file-naming", "index-reexports-only", "no-comments", "no-raw-html", "sibling-test"],
    library: [],
    next: ["private-imports", "lib-layout"],
    vite: ["private-imports"],
    shadcn: [],
  }

  static NAMES = Object.keys(HousePresets.LAYERS)

  static check(name) {
    if (!HousePresets.NAMES.includes(name)) {
      throw new TypeError(
        `house: unknown preset "${name}" (expected one of ${HousePresets.NAMES.join(", ")})`,
      )
    }
    return name
  }

  static layersFor(names = []) {
    const list = ["base", ...names.map((name) => HousePresets.check(name))]
    return Object.fromEntries(list.map((name) => [name, HousePresets.LAYERS[name]]))
  }

  static rulesFor(name) {
    const names = name === "base" ? [] : HousePresets.RULES[name]
    return [...HousePresets.RULES.base, ...names]
  }

  static OVERRIDES = {
    shadcn: [{ files: ["**/components/ui/**"], rules: { "house/no-raw-html": "off" } }],
  }

  static overrides(name) {
    return (HousePresets.OVERRIDES[name] ?? []).map((override, at) => ({
      name: `house/${name}/override-${at + 1}`,
      ...override,
    }))
  }

  static preset(plugin, name) {
    HousePresets.check(name)
    return [
      {
        name: `house/${name}`,
        files: HousePresets.CODE_FILES,
        plugins: { house: plugin },
        settings: { house: { layers: HousePresets.layersFor(name === "base" ? [] : [name]) } },
        rules: Object.fromEntries(
          HousePresets.rulesFor(name).map((rule) => [`house/${rule}`, "error"]),
        ),
      },
      ...HousePresets.overrides(name),
    ]
  }

  static build(plugin) {
    const configs = Object.fromEntries(
      HousePresets.NAMES.map((name) => [name, HousePresets.preset(plugin, name)]),
    )
    return { ...configs, recommended: configs.base }
  }

  static fromConfig(plugin, config) {
    const names = config.presets ?? []
    for (const name of names) HousePresets.check(name)
    return [
      ...HousePresets.preset(plugin, "base"),
      ...names.flatMap((name) => HousePresets.preset(plugin, name)),
      { name: "house/config", files: HousePresets.CODE_FILES, settings: { house: { config } } },
    ]
  }
}
