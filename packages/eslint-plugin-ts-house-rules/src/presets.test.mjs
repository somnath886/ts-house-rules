import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Linter } from "eslint"
import tseslint from "typescript-eslint"
import { afterAll, describe, expect, it } from "vitest"
import { HousePresets } from "./presets.mjs"
import { housePlugin } from "./plugin.mjs"
import { HouseSettings } from "./settings.mjs"

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-presets-")))

afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const typescript = {
  files: ["**/*.{ts,tsx}"],
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
}
const rooted = { settings: { house: { config: { root } } } }
const lint = (presets, rel, code) => {
  const linter = new Linter({ configType: "flat", cwd: root })
  const config = [...presets, typescript, rooted]
  return linter
    .verify(code, config, path.join(root, rel))
    .map((message) => `${message.ruleId}:${message.messageId}`)
    .sort()
}
const { base, next, vite, shadcn, library } = housePlugin.configs

describe("HousePresets", () => {
  it("names every preset and refuses unknown ones", () => {
    expect(HousePresets.NAMES).toEqual(["base", "library", "next", "vite", "shadcn"])
    expect(HousePresets.check("next")).toBe("next")
    expect(() => HousePresets.check("remix")).toThrow('house: unknown preset "remix"')
  })

  it("always puts the base layer first", () => {
    expect(Object.keys(HousePresets.layersFor(["shadcn"]))).toEqual(["base", "shadcn"])
    expect(HousePresets.layersFor()).toEqual({ base: {} })
  })

  it("runs the base rules in every preset", () => {
    expect(HousePresets.rulesFor("base")).toEqual(HousePresets.RULES.base)
    expect(HousePresets.rulesFor("next")).toEqual([
      ...HousePresets.RULES.base,
      "private-imports",
      "lib-layout",
    ])
  })

  it("builds one flat config per preset that registers the plugin", () => {
    const [config] = HousePresets.preset(housePlugin, "vite")
    expect(config.name).toBe("house/vite")
    expect(config.plugins.house).toBe(housePlugin)
    expect(Object.keys(config.settings.house.layers)).toEqual(["base", "vite"])
    expect(config.rules["house/private-imports"]).toBe("error")
    const built = HousePresets.build(housePlugin)
    expect(built.recommended).toBe(built.base)
  })

  it("bans raw HTML everywhere except the shadcn primitives", () => {
    expect(HousePresets.rulesFor("base")).toContain("no-raw-html")
    expect(HousePresets.overrides("base")).toEqual([])
    const [main, override] = HousePresets.preset(housePlugin, "shadcn")
    expect(main.rules["house/no-raw-html"]).toBe("error")
    expect(override).toEqual({
      name: "house/shadcn/override-1",
      files: ["**/components/ui/**"],
      rules: { "house/no-raw-html": "off" },
    })
  })

  it("turns a house config into presets plus the config layer", () => {
    const configs = HousePresets.fromConfig(housePlugin, { presets: ["next"], roots: ["app"] })
    expect(configs.map((config) => config.name)).toEqual([
      "house/base",
      "house/next",
      "house/config",
    ])
    expect(configs[2].settings.house.config.roots).toEqual(["app"])
    expect(HousePresets.fromConfig(housePlugin, {}).map((config) => config.name)).toEqual([
      "house/base",
      "house/config",
    ])
    expect(() => HousePresets.fromConfig(housePlugin, { presets: ["x"] })).toThrow("unknown preset")
  })

  it("base: generic naming, comments and tests under src", () => {
    expect(lint(base, "src/useThing.ts", "// note\nexport const a = 1")).toEqual([
      "house/file-naming:kebab",
      "house/no-comments:comment",
      "house/sibling-test:missingTest",
    ])
    expect(lint(base, "src/index.ts", "export const a = 1")).toContain(
      "house/index-reexports-only:index",
    )
    expect(lint(base, "app/[slug]/page.tsx", "export default () => <main />")).toEqual([
      "house/file-naming:dir",
      "house/file-naming:pascal",
    ])
  })

  it("next: route names, private folders and lib layers", () => {
    expect(lint(next, "app/(shop)/[slug]/page.tsx", "export default () => <main />")).toEqual([])
    expect(lint(next, "app/@modal/default.tsx", "export default () => null")).toEqual([])
    expect(
      lint(
        next,
        "components/home/Hero.tsx",
        'import { A } from "@/app/shop/_components/A"\nexport const Hero = A',
      ),
    ).toEqual(["house/private-imports:outside"])
    expect(
      lint(next, "lib/client/load.ts", 'import { db } from "@/lib/server/db"\nexport { db }'),
    ).toEqual(["house/lib-layout:crossing", "house/sibling-test:missingTest"])
    expect(lint(next, "lib/helpers.ts", "export type A = 1")).toEqual([
      "house/lib-layout:placement",
    ])
    expect(lint(next, "proxy.ts", "export const config = {}")).toEqual([])
  })

  it("vite: src root, @/ resolves into src, entry files pass", () => {
    expect(lint(vite, "src/main.tsx", 'import "./app"\ncreateRoot(root)')).toEqual([])
    expect(lint(vite, "src/main.ts", "export const start = () => null")).toEqual([])
    expect(lint(vite, "src/main.tsx", "export default () => null")).toEqual([
      "house/file-naming:pascal",
    ])
    expect(lint(vite, "src/main.tsx", "export const Main = () => null")).toEqual([
      "house/file-naming:pascal",
    ])
    expect(lint(vite, "src/vite-env.d.ts", "export {}")).toEqual([])
    expect(lint(vite, "src/lib/format.ts", "export const a = 1")).toEqual([
      "house/sibling-test:missingTest",
    ])
    expect(lint(vite, "src/components/Card.tsx", "export const Card = () => null")).toEqual([])
    expect(lint(vite, "src/lib/helpers.ts", "export type A = 1")).toEqual([])
  })

  it("shadcn: kebab primitives get a rename hint and lib/utils.ts is allowed", () => {
    expect(
      lint(shadcn, "components/ui/dropdown-menu.tsx", "export const DropdownMenu = () => null"),
    ).toEqual(["house/file-naming:generated"])
    const both = [...next, ...shadcn]
    expect(lint(both, "lib/utils.ts", "export type A = 1")).toEqual([])
    expect(lint(both, "components/ui/Button.tsx", "export const Button = () => null")).toEqual([])
  })

  it("library: every package src is tested", () => {
    expect(lint(library, "packages/core/src/parse.ts", "export const a = 1")).toEqual([
      "house/sibling-test:missingTest",
    ])
    expect(lint(library, "packages/core/scripts/gen.ts", "export const a = 1")).toEqual([])
  })

  it("exports the Next lists a config restates when it replaces them", () => {
    const layer = HousePresets.LAYERS.next
    expect(layer.naming.reserved).toEqual([
      { under: "**/app", stems: HousePresets.NEXT_STEMS },
      { files: HousePresets.NEXT_FILES },
    ])
    expect(layer.naming.dirPatterns).toBe(HousePresets.NEXT_DIRS)
    expect(HousePresets.NEXT_FILES).toContain("proxy.*")
    expect(HousePresets.NEXT_DIRS.map((source) => new RegExp(source).test("(shop)"))).toContain(
      true,
    )
  })

  it("lets a house config tighten the Next naming and check a tracked coverage folder", () => {
    const page = "export default () => <main />"
    const strict = HousePresets.fromConfig(housePlugin, {
      root,
      presets: ["next"],
      skipDirs: ["node_modules", ".next"],
      commentRoots: ["lib"],
      naming: {
        replace: ["reserved", "dirPatterns"],
        reserved: [
          { stems: ["index"] },
          { under: ["app", "src/app"], stems: HousePresets.NEXT_STEMS },
          { at: [".", "src"], files: HousePresets.NEXT_FILES },
        ],
        dirPatterns: [...HousePresets.NEXT_DIRS, "^__[a-z]+__$"],
      },
    })
    const loose = HousePresets.fromConfig(housePlugin, { root, presets: ["next"] })
    const cases = [
      ["components/shell/app/page.tsx", page, ["house/file-naming:pascal"]],
      [
        "components/home/proxy.tsx",
        "export const Proxy = () => null",
        ["house/file-naming:pascal"],
      ],
      ["components/home/__test-fixtures__/a.ts", "export const a = 1", ["house/file-naming:dir"]],
      [
        "lib/shared/coverage/badName.ts",
        "// note\nexport const a = 1",
        ["house/file-naming:kebab", "house/no-comments:comment", "house/sibling-test:missingTest"],
      ],
    ]
    for (const [rel, code, expected] of cases) {
      expect(lint(loose, rel, code)).toEqual([])
      expect(lint(strict, rel, code)).toEqual(expected)
    }
    expect(lint(strict, "app/(shop)/[slug]/page.tsx", page)).toEqual([])
    expect(lint(strict, "src/app/page.tsx", page)).toEqual([])
    expect(lint(strict, "proxy.ts", "export const config = {}")).toEqual([])
    expect(lint(strict, "components/home/__fixtures__/a.ts", "export const a = 1")).toEqual([])
    expect(lint(strict, "components/home/Hero.tsx", "// note\nexport const Hero = 1")).toEqual([])
    expect(lint(loose, "components/home/Hero.tsx", "// note\nexport const Hero = 1")).toEqual([
      "house/no-comments:comment",
    ])
  })

  it("composes presets through settings layers", () => {
    const settings = HouseSettings.resolve({ layers: HousePresets.layersFor(["next", "shadcn"]) })
    expect(settings.roots).toEqual(["app", "components", "lib", "hooks", "src"])
    expect(settings.libLayout.allow).toEqual(["utils.ts"])
    expect(settings.naming.generated).toEqual([{ under: "**/components/ui", tool: "shadcn" }])
  })
})
