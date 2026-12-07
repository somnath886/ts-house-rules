import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HouseModuleKind } from "./module-kind.mjs"

const parse = (code) =>
  tseslint.parser.parseForESLint(code, {
    sourceType: "module",
    ecmaVersion: "latest",
    range: true,
    loc: true,
    ecmaFeatures: { jsx: true },
  }).ast

describe("HouseModuleKind", () => {
  it("lists PascalCase value exports as component candidates", () => {
    const program = parse(
      "export const Card = () => null\nexport const cardVariants = {}\nexport type Props = {}\nexport default function Panel() { return null }",
    )
    expect(HouseModuleKind.componentExports(program)).toEqual(["Card", "Panel"])
  })

  it("treats a .tsx or .jsx file with a PascalCase or default export as a component module", () => {
    expect(HouseModuleKind.isComponentModule("Card.tsx", parse("export const Card = 1"))).toBe(true)
    expect(HouseModuleKind.isComponentModule("x.jsx", parse("export default () => null"))).toBe(
      true,
    )
    expect(HouseModuleKind.isComponentModule("x.tsx", parse("export const useX = 1"))).toBe(false)
    expect(HouseModuleKind.isComponentModule("Card.ts", parse("export const Card = 1"))).toBe(false)
    expect(HouseModuleKind.isComponentModule("x.tsx", parse("export type Card = 1"))).toBe(false)
  })

  it("accepts only imports and re-exports as a pure re-export module", () => {
    const pure = [
      "import Thing from './thing'",
      "export { Thing }",
      "export { a } from './a'",
      "export type { B } from './b'",
      "export * from './c'",
      "export * as d from './d'",
      "export default Thing",
    ].join("\n")
    expect(HouseModuleKind.isPureReexport(parse(pure))).toBe(true)
    expect(HouseModuleKind.isPureReexport(parse("export const a = 1"))).toBe(false)
    expect(HouseModuleKind.isPureReexport(parse("export type A = 1"))).toBe(false)
    expect(HouseModuleKind.isPureReexport(parse("export default function f() {}"))).toBe(false)
    expect(HouseModuleKind.isPureReexport(parse("const a = 1\nexport { a }"))).toBe(false)
    expect(HouseModuleKind.isPureReexport(parse("console.log(1)"))).toBe(false)
  })
})
