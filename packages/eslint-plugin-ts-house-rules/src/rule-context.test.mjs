import path from "node:path"
import { describe, expect, it } from "vitest"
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
    expect(settings.skipDirs).toContain("generated")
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
