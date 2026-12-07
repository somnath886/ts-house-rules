import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HousePresets } from "./presets.mjs"
import { HouseSettings } from "./settings.mjs"
import { HousePrivate, privateImports } from "./private-imports.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const parser = tseslint.parser
const root = path.resolve("/repo")
const at = (rel) => path.join(root, rel)
const options = [{ root }]
const settings = { house: { layers: HousePresets.layersFor(["next"]) } }
const tester = new RuleTester({
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
  settings,
})

tester.run("private-imports", privateImports, {
  valid: [
    {
      code: 'import { Cards } from "./_components/Cards"',
      filename: at("app/pricing/page.tsx"),
      options,
    },
    {
      code: 'import { Cards } from "@/app/pricing/_components/Cards"',
      filename: at("app/pricing/annual/page.tsx"),
      options,
    },
    {
      code: 'import { Row } from "../_components/Row"',
      filename: at("app/pricing/_components/parts/Cell.tsx"),
      options,
    },
    {
      code: 'import { Shell } from "@/app/_components/Shell"',
      filename: at("app/dashboard/page.tsx"),
      options,
    },
    { code: 'import { useState } from "react"', filename: at("components/home/X.tsx"), options },
    {
      code: 'import { Internal } from "./_internal/thing"',
      filename: at("components/home/X.tsx"),
      options,
    },
    {
      code: 'import { Cards } from "@/app/pricing/_components/Cards"',
      filename: at("components/home/X.tsx"),
      options: [{ root, privateFolders: [] }],
    },
  ],
  invalid: [
    {
      code: 'import { Cards } from "@/app/pricing/_components/Cards"',
      filename: at("components/home/X.tsx"),
      options,
      errors: [
        {
          messageId: "outside",
          data: { owner: "app/pricing", target: "app/pricing/_components/Cards" },
        },
      ],
    },
    {
      code: 'export { Cards } from "../../pricing/_components/Cards"',
      filename: at("app/billing/plans/page.tsx"),
      options,
      errors: [{ messageId: "outside" }],
    },
    {
      code: 'export * from "@/app/pricing/_lib/rates"',
      filename: at("lib/shared/rates.ts"),
      options,
      errors: [{ messageId: "outside" }],
    },
    {
      code: 'const m = import("@/app/pricing/_components/Cards")',
      filename: at("lib/client/lazy.ts"),
      options,
      errors: [{ messageId: "outside" }],
    },
    {
      code: 'vi.mock("@/app/pricing/_components/Cards")',
      filename: at("tests/unit/cards.test.ts"),
      options,
      errors: [{ messageId: "outside" }],
    },
    {
      code: 'import { Cards } from "@/src/app/(shop)/_parts/Cards"',
      filename: at("src/components/X.tsx"),
      options,
      errors: [
        {
          messageId: "outside",
          data: { owner: "src/app/(shop)", target: "src/app/(shop)/_parts/Cards" },
        },
      ],
    },
    {
      code: 'import { Thing } from "@/src/_shared/thing"',
      filename: at("lib/a.ts"),
      options: [{ root, privateFolders: [{ pattern: "^_shared$" }] }],
      errors: [{ messageId: "outside", data: { owner: "src", target: "src/_shared/thing" } }],
    },
  ],
})

describe("HousePrivate", () => {
  const resolved = HouseSettings.resolve({ layers: HousePresets.layersFor(["next"]) })

  it("finds the owner of a private folder below the configured parent", () => {
    expect(HousePrivate.owner("app/pricing/_components/Cards", resolved)).toBe("app/pricing")
    expect(HousePrivate.owner("app/_components/Shell", resolved)).toBe("app")
    expect(HousePrivate.owner("components/_internal/x", resolved)).toBeNull()
    expect(HousePrivate.owner("app/__snapshots__/x", resolved)).toBeNull()
  })

  it("decides whether an import may reach a private folder", () => {
    expect(HousePrivate.allowed("app/a/page.tsx", "./_parts/X", resolved)).toEqual({ ok: true })
    expect(HousePrivate.allowed("lib/x.ts", "react", resolved)).toEqual({ ok: true })
    expect(HousePrivate.allowed("lib/x.ts", "@/app/a/_parts/X", resolved)).toEqual({
      ok: false,
      owner: "app/a",
      target: "app/a/_parts/X",
    })
  })
})
