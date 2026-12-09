import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HousePresets } from "./presets.mjs"
import { HouseSettings } from "./settings.mjs"
import { HouseFileCheck, fileNaming } from "./file-naming.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const parser = tseslint.parser
const root = path.resolve("/repo")
const at = (rel) => path.join(root, rel)
const options = [{ root }]
const next = { house: { layers: HousePresets.layersFor(["next", "shadcn"]) } }
const tester = new RuleTester({
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

const component = "export const Card = () => <b />"
const strict = {
  house: {
    layers: HousePresets.layersFor(["next", "shadcn"]),
    config: {
      skipDirs: ["node_modules"],
      naming: {
        replace: ["reserved", "dirPatterns"],
        reserved: [
          { stems: ["index"] },
          { under: ["app", "src/app"], stems: HousePresets.NEXT_STEMS },
          { at: [".", "src"], files: HousePresets.NEXT_FILES },
        ],
        dirPatterns: [...HousePresets.NEXT_DIRS, "^__[a-z]+__$"],
      },
    },
  },
}
const page = "export default function Page() { return <main /> }"

tester.run("file-naming", fileNaming, {
  valid: [
    { code: component, filename: at("src/home/Card.tsx"), options },
    { code: "export const useThing = () => 1", filename: at("src/hooks/use-thing.ts"), options },
    { code: "export class Thing {}", filename: at("src/thing.ts"), options },
    { code: 'export { Card } from "./Card"', filename: at("src/home/index.ts"), options },
    { code: "export {}", filename: at("src/home/Card.test.tsx"), options },
    { code: "export default {}", filename: at("vitest.config.mts"), options },
    { code: component, filename: path.resolve("/elsewhere/bad_name.tsx"), options },
    { code: component, filename: at("node_modules/pkg/bad_name.tsx"), options },
    {
      code: "export default function Page() { return <main /> }",
      filename: at("app/(shop)/[slug]/page.tsx"),
      options,
      settings: next,
    },
    {
      code: component,
      filename: at("app/shop/_components/@modal/Cards.tsx"),
      options,
      settings: next,
    },
    { code: "export {}", filename: at("sentry.edge.config.ts"), options, settings: next },
    { code: page, filename: at("components/shell/app/page.tsx"), options, settings: next },
    {
      code: "export const Proxy = () => <b />",
      filename: at("components/home/proxy.tsx"),
      options,
      settings: next,
    },
    {
      code: "export const a = 1",
      filename: at("components/home/__test-fixtures__/a.ts"),
      options,
      settings: next,
    },
    {
      code: "export const useCoverage = () => 1",
      filename: at("src/coverage/useCoverage.ts"),
      options,
    },
    { code: page, filename: at("app/(shop)/[slug]/page.tsx"), options, settings: strict },
    { code: page, filename: at("src/app/@modal/_parts/page.tsx"), options, settings: strict },
    {
      code: "export const Proxy = () => <b />",
      filename: at("src/proxy.tsx"),
      options,
      settings: strict,
    },
    {
      code: "export const a = 1",
      filename: at("components/home/__fixtures__/a.ts"),
      options,
      settings: strict,
    },
  ],
  invalid: [
    {
      code: component,
      filename: at("src/home/form.tsx"),
      options,
      errors: [{ messageId: "pascal", data: { from: "form.tsx", to: "Form.tsx" } }],
    },
    {
      code: page,
      filename: at("components/shell/app/page.tsx"),
      options,
      settings: strict,
      errors: [{ messageId: "pascal", data: { from: "page.tsx", to: "Page.tsx" } }],
    },
    {
      code: "export const Proxy = () => <b />",
      filename: at("components/home/proxy.tsx"),
      options,
      settings: strict,
      errors: [{ messageId: "pascal", data: { from: "proxy.tsx", to: "Proxy.tsx" } }],
    },
    {
      code: "export const a = 1",
      filename: at("components/home/__test-fixtures__/a.ts"),
      options,
      settings: strict,
      errors: [{ messageId: "dir", data: { dirs: "__test-fixtures__" } }],
    },
    {
      code: "export const useCoverage = () => 1",
      filename: at("components/coverage/useCoverage.ts"),
      options,
      settings: strict,
      errors: [{ messageId: "kebab", data: { from: "useCoverage.ts", to: "use-coverage.ts" } }],
    },
    {
      code: "export const useCoverage = () => 1",
      filename: at("src/build/useCoverage.ts"),
      options: [{ root, skipDirs: [] }],
      errors: [{ messageId: "kebab" }],
    },
    {
      code: "export const Button = () => <button />\nexport const buttonVariants = {}",
      filename: at("components/ui/button.tsx"),
      options,
      settings: next,
      errors: [
        {
          messageId: "generated",
          data: { tool: "shadcn", from: "button.tsx", to: "Button.tsx" },
        },
      ],
    },
    {
      code: "export const useThing = () => 1",
      filename: at("src/hooks/useThing.ts"),
      options,
      errors: [{ messageId: "kebab", data: { from: "useThing.ts", to: "use-thing.ts" } }],
    },
    {
      code: "export const styles = {}",
      filename: at("src/home/form.css.ts"),
      options,
      errors: [{ messageId: "suffix", data: { allowed: ".test, .d" } }],
    },
    {
      code: component,
      filename: at("src/OrderHistory/Card.tsx"),
      options,
      errors: [{ messageId: "dir", data: { dirs: "OrderHistory" } }],
    },
    {
      code: "export default function Page() { return <main /> }",
      filename: at("app/(shop)/[slug]/page.tsx"),
      options,
      errors: [
        { messageId: "dir", data: { dirs: "(shop), [slug]" } },
        { messageId: "pascal", data: { from: "page.tsx", to: "Page.tsx" } },
      ],
    },
    {
      code: "export const x = 1",
      filename: at("src/Bad_Name.md.ts"),
      options,
      errors: [{ messageId: "suffix" }],
    },
  ],
})

describe("HouseFileCheck", () => {
  const settings = HouseSettings.resolve()

  it("checks only the name when there is no program", () => {
    expect(HouseFileCheck.problems("src/Order_History/x.md", null, settings)).toEqual([
      { messageId: "dir", data: { dirs: "Order_History" } },
    ])
    expect(HouseFileCheck.problems("src/hooks/use_x.md", null, settings)).toEqual([
      { messageId: "case", data: {} },
    ])
    expect(HouseFileCheck.problems("src/hooks/use-x.md", null, settings)).toEqual([])
  })
})
