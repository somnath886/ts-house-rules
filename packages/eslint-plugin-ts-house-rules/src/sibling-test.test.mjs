import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { afterAll, describe, expect, it } from "vitest"
import { HouseSettings } from "./settings.mjs"
import { HouseSiblingTest, siblingTest } from "./sibling-test.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-sibling-test-")))
const at = (rel) => path.join(root, rel)
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(at(rel)), { recursive: true })
  fs.writeFileSync(at(rel), text)
}

write("packages/core/src/tested.test.ts", "")
write("packages/ui/src/Shell.test.tsx", "")
write("packages/core/src/js-tested.test.mjs", "")
write("packages/core/src/js-unrun.test.cjs", "")
write("tools/build.test.mjs", "")

afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const parser = tseslint.parser
const options = [
  {
    root,
    roots: ["packages", "tools", "apps"],
    testedRoots: ["packages/*/src", "tools"],
    testExtensions: [".test.ts", ".test.tsx", ".test.mjs"],
  },
]
const tester = new RuleTester({ languageOptions: { parser } })

tester.run("sibling-test", siblingTest, {
  valid: [
    { code: "export const a = 1", filename: at("packages/core/src/tested.ts"), options },
    { code: "export const Shell = () => null", filename: at("packages/ui/src/Shell.tsx"), options },
    {
      code: "export type A = 1\nexport interface B { b: 1 }\nexport type { C } from './c'\nexport { type D } from './d'\nexport declare const e: number",
      filename: at("packages/core/src/types.ts"),
      options,
    },
    { code: "export const a = 1", filename: at("apps/web/src/untested.ts"), options },
    { code: "export const a = 1", filename: at("packages/core/scripts/untested.ts"), options },
    { code: "export const a = 1", filename: at("vendor/untested.ts"), options },
    { code: "export const a = 1", filename: at("tools/build.mjs"), options },
    { code: "export const a = 1", filename: at("packages/core/src/js-tested.js"), options },
    { code: "export {}", filename: at("packages/core/src/orphan.test.ts"), options },
    { code: "export declare const a: 1", filename: at("packages/core/src/env.d.ts"), options },
  ],
  invalid: [
    {
      code: "export const a = 1",
      filename: at("packages/core/src/untested.ts"),
      options,
      errors: [
        {
          messageId: "missingTest",
          data: { expected: "packages/core/src/untested.test.{ts,tsx,mjs}" },
        },
      ],
    },
    {
      code: "export type A = 1\nexport const b = 2",
      filename: at("packages/core/src/mixed.ts"),
      options,
      errors: [{ messageId: "missingTest" }],
    },
    {
      code: "const sideEffect = 1\nvoid sideEffect",
      filename: at("packages/core/src/no-exports.ts"),
      options,
      errors: [{ messageId: "missingTest" }],
    },
    {
      code: "export * from './x'",
      filename: at("packages/core/src/barrel.ts"),
      options,
      errors: [{ messageId: "missingTest" }],
    },
    {
      code: "export const a = 1",
      filename: at("packages/core/src/js-unrun.cjs"),
      options,
      errors: [{ messageId: "missingTest" }],
    },
    {
      code: "export const a = 1",
      filename: at("tools/lint.mjs"),
      options: [{ ...options[0], testExtensions: [".test.mjs"] }],
      errors: [{ messageId: "missingTest", data: { expected: "tools/lint.test.mjs" } }],
    },
  ],
})

describe("HouseSiblingTest", () => {
  it("formats the expected test name and finds an existing test", () => {
    const settings = HouseSettings.resolve({ config: { testExtensions: [".test.ts"] } })
    expect(HouseSiblingTest.expected(at("src/a.ts"), root, settings)).toBe("src/a.test.ts")
    expect(HouseSiblingTest.hasTest(at("packages/core/src/tested.ts"), settings)).toBe(true)
    expect(HouseSiblingTest.hasTest(at("packages/core/src/other.ts"), settings)).toBe(false)
  })
})
