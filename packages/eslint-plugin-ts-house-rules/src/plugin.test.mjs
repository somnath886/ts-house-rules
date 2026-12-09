import path from "node:path"
import { Linter } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HousePlugin, housePlugin } from "./plugin.mjs"

const parser = tseslint.parser
const root = path.resolve("/repo")

describe("housePlugin", () => {
  it("exposes every rule and the presets", () => {
    expect(housePlugin.meta).toEqual({
      name: "eslint-plugin-ts-house-rules",
      version: "0.6.0",
      namespace: "house",
    })
    expect(Object.keys(housePlugin.rules).sort()).toEqual([
      "file-naming",
      "index-reexports-only",
      "lib-layout",
      "no-comments",
      "no-raw-html",
      "private-imports",
      "sibling-test",
    ])
    expect(Object.keys(housePlugin.configs).sort()).toEqual([
      "base",
      "library",
      "next",
      "recommended",
      "shadcn",
      "vite",
    ])
    expect(housePlugin.configs.next[0].plugins.house).toBe(housePlugin)
  })

  it("runs end to end through Linter", () => {
    const linter = new Linter({ configType: "flat", cwd: root })
    const config = [
      {
        files: ["**/*.tsx"],
        languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { house: housePlugin },
        rules: {
          "house/file-naming": ["warn", { root }],
          "house/private-imports": ["error", { root, privateFolders: [{ pattern: "^_" }] }],
        },
      },
    ]
    const messages = linter.verify(
      'import C from "../../app/pricing/_components/Cards"\nexport const Form = () => <C />',
      config,
      path.join(root, "src/components/form.tsx"),
    )
    expect(messages.map((message) => [message.ruleId, message.severity])).toEqual([
      ["house/file-naming", 1],
      ["house/private-imports", 2],
    ])
  })
})

describe("HousePlugin", () => {
  it("configures the presets a house config names", () => {
    const configs = HousePlugin.configure({ root, presets: ["vite"] })
    expect(configs.map((config) => config.name)).toEqual([
      "house/base",
      "house/vite",
      "house/config",
    ])
    expect(() => HousePlugin.configure({ unknown: 1 })).toThrow('unknown key "unknown"')
    const shared = HousePlugin.configure({
      docs: { roots: ["src"] },
      commitHygiene: { blocked: [] },
    })
    expect(shared.at(-1).settings.house.config.docs).toEqual({ roots: ["src"] })
    const linter = new Linter({ configType: "flat", cwd: root })
    const messages = linter.verify(
      "// note\nexport const a = 1",
      configs,
      path.join(root, "src/lib/a.js"),
    )
    expect(messages.map((message) => message.ruleId)).toEqual([
      "house/no-comments",
      "house/sibling-test",
    ])
    const withShared = HousePlugin.configure({
      root,
      presets: ["vite"],
      docs: { roots: ["src"] },
      commitHygiene: { blocked: [".env"] },
    })
    const again = linter.verify(
      "// note\nexport const a = 1",
      withShared,
      path.join(root, "src/lib/a.js"),
    )
    expect(again.map((message) => message.ruleId)).toEqual([
      "house/no-comments",
      "house/sibling-test",
    ])
  })
})
