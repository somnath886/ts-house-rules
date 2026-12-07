import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HouseExports } from "./exports.mjs"

const parse = (code) =>
  tseslint.parser.parseForESLint(code, {
    sourceType: "module",
    ecmaVersion: "latest",
    range: true,
    loc: true,
  }).ast
const names = (code) => HouseExports.of(parse(code)).map((entry) => [entry.name, entry.typeOnly])

describe("HouseExports", () => {
  it("enumerates every export form", () => {
    const code = [
      "export const a = 1, { b, c: [d], ...e } = {} as never",
      "export function f() {}",
      "export class K {}",
      "export enum E { A }",
      "export type T = 1",
      "export interface I {}",
      "export declare function g(): void",
      "const h = 1",
      "export { h as renamed }",
      "export type { T as T2 }",
      "export { type I as I2 } from './x'",
      "export * from './y'",
      "export * as ns from './z'",
      "export type * as typesNs from './w'",
      "export default h",
    ].join("\n")
    expect(names(code)).toEqual([
      ["a", false],
      ["b", false],
      ["d", false],
      ["e", false],
      ["f", false],
      ["K", false],
      ["E", false],
      ["T", true],
      ["I", true],
      ["g", true],
      ["renamed", false],
      ["T2", true],
      ["I2", true],
      [null, false],
      ["ns", false],
      ["typesNs", true],
      ["h", false],
    ])
  })

  it("names default exports by their local name or default", () => {
    expect(names("export default function build() {}")).toEqual([["build", false]])
    expect(names("export default class {}")).toEqual([["default", false]])
    expect(names("export default interface Shape {}")).toEqual([["Shape", true]])
    expect(names("export default 1 + 1")).toEqual([["default", false]])
  })

  it("maps a default declaration to entries", () => {
    expect(HouseExports.fromDefault({ type: "Identifier", name: "x" })).toEqual([
      { name: "x", local: "x", typeOnly: false },
    ])
    expect(HouseExports.fromDefault({ type: "BinaryExpression" })).toEqual([
      { name: "default", local: null, typeOnly: false },
    ])
  })

  it("collects identifiers from binding patterns", () => {
    const pattern = parse("const { a, b: [c, ...d], e = 1, ...f } = x").body[0].declarations[0].id
    expect(HouseExports.patternNames(pattern)).toEqual(["a", "c", "d", "e", "f"])
    expect(HouseExports.patternNames(null)).toEqual([])
    expect(HouseExports.patternNames({ type: "MemberExpression" })).toEqual([])
  })

  it("reads specifier names from identifiers and string literals", () => {
    expect(HouseExports.specifierName({ type: "Identifier", name: "x" })).toBe("x")
    expect(HouseExports.specifierName({ type: "Literal", value: "y-z" })).toBe("y-z")
    expect(HouseExports.specifierName(null)).toBeNull()
  })

  it("maps declarations to entries", () => {
    const program = parse("export type A = 1\nexport declare const b: number\nexport const c = 1")
    expect(program.body.map((node) => HouseExports.declared(node.declaration))).toEqual([
      [{ name: "A", local: "A", typeOnly: true }],
      [{ name: "b", local: "b", typeOnly: true }],
      [{ name: "c", local: "c", typeOnly: false }],
    ])
    expect(HouseExports.declared({ type: "FunctionDeclaration", id: null })).toEqual([])
  })

  it("detects type-only modules", () => {
    expect(HouseExports.typeOnly(parse("export type A = 1\nexport interface B {}"))).toBe(true)
    expect(HouseExports.typeOnly(parse("export type A = 1\nexport const b = 1"))).toBe(false)
    expect(HouseExports.typeOnly(parse("const a = 1"))).toBe(false)
  })
})
