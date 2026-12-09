import path from "node:path"
import { Linter } from "eslint"
import { describe, expect, it } from "vitest"
import { housePlugin } from "./plugin.mjs"
import { HouseRuleContext } from "./rule-context.mjs"

const root = path.resolve("/work/repo")
const context = (overrides) => ({
  options: [],
  settings: {},
  cwd: root,
  physicalFilename: path.join(root, "src/a.ts"),
  ...overrides,
})

describe("HouseRuleContext", () => {
  it("lists every settings key in the option schema", () => {
    const schema = HouseRuleContext.OPTIONS_SCHEMA[0]
    expect(schema.additionalProperties).toBe(false)
    expect(schema.properties.root).toEqual({ type: "string" })
    expect(Object.keys(schema.properties)).toContain("libLayout")
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(["commentRoots", "orphanTests", "suppressible", "skipDirs"]),
    )
  })

  it("limits orphanTests and naming.replace to the values the config accepts", () => {
    const { properties } = HouseRuleContext.OPTIONS_SCHEMA[0]
    expect(properties.orphanTests).toEqual({ enum: ["free", "listed", "exact"] })
    expect(properties.naming.additionalProperties).toBe(false)
    expect(properties.naming.properties.replace.items).toEqual({
      enum: ["qualifiers", "reserved", "dirPatterns", "generated"],
    })
    expect(Object.keys(properties.naming.properties)).toEqual(
      expect.arrayContaining(["componentCase", "qualifiers", "reserved", "replace"]),
    )
    expect(HouseRuleContext.KEY_SCHEMAS.root).toEqual({ type: "string" })
    expect(properties.suppressionPrefix).toEqual({
      anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
    })
    expect(() =>
      HouseRuleContext.settings(context({ options: [{ suppressionPrefix: [7] }] })),
    ).toThrow('house rule options: "suppressionPrefix" is a string or a list of strings')
    expect(() =>
      HouseRuleContext.settings(context({ options: [{ orphanTests: "loose" }] })),
    ).toThrow('house rule options: "orphanTests" is one of')
    expect(() =>
      HouseRuleContext.settings(context({ options: [{ naming: { replace: ["stems"] } }] })),
    ).toThrow('house rule options: "naming.replace" lists any of')
  })

  it("makes ESLint refuse a rule configured with an unknown mode or list name", () => {
    const lint = (options) =>
      new Linter({ configType: "flat" }).verify(
        "export {}\n",
        [{ plugins: { house: housePlugin }, rules: { "house/sibling-test": ["error", options] } }],
        "src/a.js",
      )
    expect(() => lint({ orphanTests: "nope" })).toThrow(
      'Value "nope" should be equal to one of the allowed values',
    )
    expect(() => lint({ naming: { replace: ["stems"] } })).toThrow(
      'Value "stems" should be equal to one of the allowed values',
    )
    expect(() => lint({ naming: { casing: "x" } })).toThrow('Unexpected property "casing"')
    expect(() => lint({ suppressionPrefix: 7 })).toThrow("should match some schema in anyOf")
    expect(() => lint({ suppressionPrefix: ["house/", 7] })).toThrow(
      "should match some schema in anyOf",
    )
    expect(lint({ suppressionPrefix: ["house/", "extra/"], roots: [] })).toEqual([])
    expect(lint({ suppressionPrefix: [], roots: [] })).toEqual([])
    expect(lint({ suppressionPrefix: "", roots: [] })).toEqual([])
    expect(lint({ orphanTests: "exact", naming: { replace: ["reserved"] }, roots: [] })).toEqual([])
  })

  it("resolves settings from shared layers, the config and the rule options", () => {
    const settings = HouseRuleContext.settings(
      context({
        settings: {
          house: { layers: { next: { roots: ["app"] } }, config: { suppressionPrefix: "acme/" } },
        },
        options: [{ skipDirs: ["generated"] }],
      }),
    )
    expect(settings.roots).toEqual(["app"])
    expect(settings.suppressionPrefix).toBe("acme/")
    expect(settings.skipDirs).toEqual(["generated"])
    const listed = HouseRuleContext.settings(
      context({
        settings: { house: { config: { suppressionPrefix: ["house/", "extra/"] } } },
        options: [{ suppressionPrefix: ["extra/"] }],
      }),
    )
    expect(listed.suppressionPrefix).toEqual(["extra/"])
  })

  it("roots at the configured root or the ESLint cwd", () => {
    expect(HouseRuleContext.root(context())).toBe(root)
    expect(HouseRuleContext.root(context({ options: [{ root: "/other" }] }))).toBe("/other")
  })

  it("describes the linted file", () => {
    expect(HouseRuleContext.file(context())).toMatchObject({
      root,
      rel: "src/a.ts",
      filename: path.join(root, "src/a.ts"),
      inTree: true,
    })
    const outside = context({ physicalFilename: path.resolve("/elsewhere/a.ts") })
    expect(HouseRuleContext.file(outside).inTree).toBe(false)
  })
})
