import path from "node:path"
import { describe, expect, it } from "vitest"
import { HouseParser } from "./parser.mjs"

const file = (name) => path.resolve("/work/repo/src", name)

describe("HouseParser", () => {
  it("loads the typescript-eslint parser when it is installed", async () => {
    const parser = await HouseParser.typescriptParser()
    expect(typeof parser.parseForESLint).toBe("function")
  })

  it("parses TypeScript and JSX with comments attached", async () => {
    const parse = await HouseParser.create()
    const program = parse(
      "export const C = (p: { a: number }) => <b>{/* jsx */}{p.a}</b> // tail\n",
      file("C.tsx"),
    )
    expect(program.type).toBe("Program")
    expect(program.comments.map((comment) => comment.value)).toEqual([" jsx ", " tail"])
  })

  it("parses JavaScript with the default parser and keeps a shebang", () => {
    const program = HouseParser.parse(
      "#!/usr/bin/env node\nexport const a = 1 /* b */\n",
      file("a.mjs"),
    )
    expect(program.comments.map((comment) => [comment.type, comment.value])).toEqual([
      ["Shebang", "/usr/bin/env node"],
      ["Block", " b "],
    ])
    const cjs = HouseParser.parse("module.exports = { a: 1 }\n", file("a.cjs"))
    expect(cjs.body).toHaveLength(1)
  })

  it("throws on syntax errors and on TypeScript without a parser", () => {
    expect(() => HouseParser.parse("export const = 1", file("broken.mjs"))).toThrow()
    expect(() => HouseParser.parse("export const a = 1", file("a.ts"))).toThrow(
      "typescript-eslint is required to parse",
    )
  })

  it("builds a capture config for the file kind", () => {
    const capture = { create: () => ({}) }
    const [config] = HouseParser.config(file("a.cts"), null, capture)
    expect(config.languageOptions.sourceType).toBe("commonjs")
    expect(config.languageOptions.parser).toBeUndefined()
    expect(config.plugins.capture.rules.program).toBe(capture)
  })
})
