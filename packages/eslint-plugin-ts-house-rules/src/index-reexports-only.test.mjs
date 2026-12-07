import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HouseIndexCheck, indexReexportsOnly } from "./index-reexports-only.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const parser = tseslint.parser
const root = path.resolve("/repo")
const at = (rel) => path.join(root, rel)
const options = [{ root }]
const tester = new RuleTester({
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

tester.run("index-reexports-only", indexReexportsOnly, {
  valid: [
    {
      code: 'export { Card } from "./Card"\nexport type { CardProps } from "./Card"\nexport * from "./parts"',
      filename: at("src/home/index.ts"),
      options,
    },
    {
      code: 'import Panel from "./Panel"\nexport default Panel',
      filename: at("src/panel/index.tsx"),
      options,
    },
    { code: "export const a = 1", filename: at("src/home/not-index.ts"), options },
    { code: "export const a = 1", filename: at("src/home/index.test.ts"), options },
    { code: 'export * from "./a"', filename: at("src/home/index.d.ts"), options },
    { code: "export const a = 1", filename: path.resolve("/elsewhere/index.ts"), options },
  ],
  invalid: [
    {
      code: "export const Header = () => <header />",
      filename: at("src/ui/header/index.tsx"),
      options,
      errors: [{ messageId: "index" }],
    },
    {
      code: 'export * from "./a"\nexport type Shape = { a: 1 }',
      filename: at("src/shapes/index.ts"),
      options,
      errors: [{ messageId: "index" }],
    },
    {
      code: "export const registry = new Map()",
      filename: at("src/registry/index.mjs"),
      options,
      errors: [{ messageId: "index" }],
    },
    {
      code: "export declare const a: number",
      filename: at("src/home/index.d.ts"),
      options,
      errors: [{ messageId: "index" }],
    },
  ],
})

describe("HouseIndexCheck", () => {
  const program = (code) =>
    parser.parseForESLint(code, { sourceType: "module", range: true, loc: true }).ast

  it("applies to index sources only", () => {
    expect(HouseIndexCheck.applies("src/index.ts")).toBe(true)
    expect(HouseIndexCheck.applies("src/index.test.ts")).toBe(false)
    expect(HouseIndexCheck.applies("src/index.d.ts")).toBe(true)
    expect(HouseIndexCheck.applies("src/index.md")).toBe(false)
    expect(HouseIndexCheck.applies("src/indexes.ts")).toBe(false)
  })

  it("passes non-index files and pure index files", () => {
    expect(HouseIndexCheck.ok("src/a.ts", program("export const a = 1"))).toBe(true)
    expect(HouseIndexCheck.ok("src/index.ts", program('export * from "./a"'))).toBe(true)
    expect(HouseIndexCheck.ok("src/index.ts", program("export const a = 1"))).toBe(false)
  })
})
