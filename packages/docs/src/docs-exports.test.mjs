import { describe, expect, it } from "vitest"
import { DocsExports } from "./docs-exports.mjs"

const parser = DocsExports.parser()
const parse = (code, file = "x.ts") => DocsExports.parse(code, file, parser)

const SOURCE = [
  "export type Shape = { a: number }",
  "export class Gadget {",
  "  static readonly LIMIT = 3",
  "  static run() {}",
  "  private hidden() {}",
  "}",
  "export const table = { row() {} }",
  "export default function Main() {}",
].join("\n")

describe("DocsExports", () => {
  it("lists the backticked level-two headings only", () => {
    const markdown =
      "# x.ts\n\n## `Shape`\n\n## Tests\n\n### `nested`\n\n## `Gadget.run` (static)\n"
    expect(DocsExports.headings(markdown)).toEqual(["Shape", "Gadget.run"])
  })

  it("collects exports, class members and whether the module re-exports everything", () => {
    const names = DocsExports.names(parse(SOURCE))
    expect([...names.exports].sort()).toEqual(["Gadget", "Main", "Shape", "table"])
    expect([...names.members.get("Gadget")].sort()).toEqual(["LIMIT", "hidden", "run"])
    expect(names.open).toBe(false)
    expect(DocsExports.names(parse('export * from "./other"')).open).toBe(true)
  })

  it("flags headings whose export or class member is gone", () => {
    const markdown = [
      "## `Shape`",
      "## `Gadget`",
      "## `Gadget.run`",
      "## `Gadget.LIMIT`",
      "## `Gadget.removed`",
      "## `table.row`",
      "## `Main`",
      "## `wallet(text, input)`",
      "## `Removed`",
    ].join("\n\n")
    expect(DocsExports.stale(markdown, parse(SOURCE))).toEqual([
      "Gadget.removed",
      "wallet(text, input)",
      "Removed",
    ])
  })

  it("does not judge a module that re-exports another with export *", () => {
    expect(DocsExports.stale("## `Anything`", parse('export * from "./other"'))).toEqual([])
  })

  it("matches headings only at the start of a level-two line", () => {
    expect(DocsExports.hasHeading("## `A` and more", "A")).toBe(true)
    expect(DocsExports.hasHeading("### `A`", "A")).toBe(false)
    expect(DocsExports.hasHeading("text ## `A`", "A")).toBe(false)
  })

  it("finds names inside backtick spans as whole words", () => {
    expect(DocsExports.mentions("call `Store.of(x)`", "of")).toBe(true)
    expect(DocsExports.mentions("call `offset`", "of")).toBe(false)
    expect(DocsExports.mentions("call of", "of")).toBe(false)
    expect(DocsExports.mentions("`$run`", "run")).toBe(false)
  })

  it("lists exports without a heading and public methods never mentioned", () => {
    const source = [
      "export class Store { static of() {}; static run = () => {}; private hidden() {} }",
      "export const Thing = class { get size() { return 1 } }",
      "export default function () {}",
    ].join("\n")
    expect(DocsExports.uncovered("## `Store`\n\nOnly `of` is described.", parse(source))).toEqual([
      "Thing",
      "default",
      "Store.run",
      "Thing.size",
    ])
  })

  it("counts a const declared in the Constants code block as covered", () => {
    const source = "export const LIMIT = 3\nexport const OTHER = 4"
    const markdown = "## Constants\n\n```ts\nconst LIMIT: 3\n```\n\nAlso `OTHER` in prose."
    expect(DocsExports.uncovered(markdown, parse(source))).toEqual(["OTHER"])
  })

  it("parses TSX when given a .tsx path", () => {
    const program = parse("export function Card() { return <div>{1}</div> }", "Card.tsx")
    expect(DocsExports.stale("## `Card`\n\n## `Gone`", program)).toEqual(["Gone"])
  })
})

describe("DocsExports options", () => {
  it("parses JSX in .js and .jsx files", () => {
    const program = parse("export function Card() { return <div /> }", "Card.jsx")
    expect(DocsExports.names(program).exports.has("Card")).toBe(true)
    expect(() => parse("export const a = <div />", "a.js")).not.toThrow()
  })

  it("reads Constants blocks only in the accepted languages", () => {
    const source = "export const LIMIT = 3"
    const markdown = "## Constants\n\n```js\nconst LIMIT = 3\n```\n"
    expect(DocsExports.uncovered(markdown, parse(source))).toEqual([])
    expect(DocsExports.uncovered(markdown, parse(source), new Set(["ts"]))).toEqual(["LIMIT"])
  })
})
