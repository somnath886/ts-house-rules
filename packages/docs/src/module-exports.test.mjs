import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { ModuleExports } from "./module-exports.mjs"

const parser = tseslint.parser
const parse = (code) =>
  parser.parseForESLint(code, {
    sourceType: "module",
    ecmaVersion: "latest",
    range: true,
    loc: true,
  }).ast
const names = (code) => ModuleExports.of(parse(code)).map((entry) => [entry.name, entry.typeOnly])

describe("ModuleExports", () => {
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

  it("collects identifiers from binding patterns", () => {
    const pattern = parse("const { a, b: [c, ...d], e = 1, ...f } = x").body[0].declarations[0].id
    expect(ModuleExports.patternNames(pattern)).toEqual(["a", "c", "d", "e", "f"])
    expect(ModuleExports.patternNames(null)).toEqual([])
    expect(ModuleExports.patternNames({ type: "MemberExpression" })).toEqual([])
  })

  it("reads specifier names from identifiers and string literals", () => {
    expect(ModuleExports.specifierName({ type: "Identifier", name: "x" })).toBe("x")
    expect(ModuleExports.specifierName({ type: "Literal", value: "y-z" })).toBe("y-z")
    expect(ModuleExports.specifierName(null)).toBeNull()
  })

  it("maps declarations to entries", () => {
    const program = parse("export type A = 1\nexport declare const b: number\nexport const c = 1")
    expect(program.body.map((node) => ModuleExports.declared(node.declaration))).toEqual([
      [{ name: "A", local: "A", typeOnly: true }],
      [{ name: "b", local: "b", typeOnly: true }],
      [{ name: "c", local: "c", typeOnly: false }],
    ])
  })

  it("detects type-only modules", () => {
    expect(ModuleExports.typeOnly(parse("export type A = 1\nexport interface B {}"))).toBe(true)
    expect(ModuleExports.typeOnly(parse("export type A = 1\nexport const b = 1"))).toBe(false)
    expect(ModuleExports.typeOnly(parse("const a = 1"))).toBe(false)
  })

  it("finds exported classes and their public methods", () => {
    const program = parse(
      [
        "export class Store {",
        "  static of() {}",
        "  get size() { return 0 }",
        "  set size(v) {}",
        "  read() {}",
        "  'quoted'() {}",
        "  [Symbol.iterator]() {}",
        "  private hidden() {}",
        "  protected guarded() {}",
        "  #secret() {}",
        "  constructor() {}",
        "  field = 1",
        "}",
        "class Local { go() {} }",
        "export { Local as Alias }",
        "export const notAClass = 1",
      ].join("\n"),
    )
    const classes = ModuleExports.classes(program)
    expect(classes.map((entry) => entry.name)).toEqual(["Store", "Alias"])
    expect(ModuleExports.publicMethods(classes[0].node)).toEqual(["of", "size", "read", "quoted"])
    expect(ModuleExports.publicMethods(classes[1].node)).toEqual(["go"])
    expect(ModuleExports.classNamed(program, "Local").id.name).toBe("Local")
    expect(ModuleExports.classNamed(program, "Missing")).toBeNull()
  })

  it("finds class expressions bound by an exported const", () => {
    const program = parse(
      [
        "export const C = class Named {",
        "  static m() {}",
        "  run() {}",
        "  private hidden() {}",
        "}",
        "const D = class { go() {} }, notAClass = 1",
        "export { D as Dee, notAClass }",
        "let E = class { e() {} }",
        "export default E",
        "export const [F] = [class { f() {} }]",
      ].join("\n"),
    )
    const classes = ModuleExports.classes(program)
    expect(classes.map((entry) => entry.name)).toEqual(["C", "Dee", "E"])
    expect(classes.map((entry) => entry.node.type)).toEqual([
      "ClassExpression",
      "ClassExpression",
      "ClassExpression",
    ])
    expect(ModuleExports.publicMethods(classes[0].node)).toEqual(["m", "run"])
    expect(ModuleExports.publicMethods(classes[1].node)).toEqual(["go"])
    expect(ModuleExports.publicMethods(classes[2].node)).toEqual(["e"])
    expect(ModuleExports.classNamed(program, "notAClass")).toBeNull()
    expect(ModuleExports.classNamed(program, "Named")).toBeNull()
  })

  it("counts function-valued class properties as methods", () => {
    const program = parse(
      [
        "export class Tasks {",
        "  static run = () => {}",
        "  load = async () => {}",
        "  legacy = function () {}",
        "  static named = function inner() {}",
        "  count = 1",
        "  label = 'x'",
        "  declared?: () => void",
        "  call = make(() => {})",
        "  private hiddenArrow = () => {}",
        "  protected guardedArrow = () => {}",
        "  #secretArrow = () => {}",
        "  public open = () => {}",
        "}",
        "export const Inline = class { static run = () => {}; x = 1 }",
      ].join("\n"),
    )
    const classes = ModuleExports.classes(program)
    expect(ModuleExports.publicMethods(classes[0].node)).toEqual([
      "run",
      "load",
      "legacy",
      "named",
      "open",
    ])
    expect(ModuleExports.publicMethods(classes[1].node)).toEqual(["run"])
  })

  it("decides which class members are methods", () => {
    const value = (type) => ({ type: "PropertyDefinition", value: { type } })
    expect(ModuleExports.isMethod({ type: "MethodDefinition", kind: "method" })).toBe(true)
    expect(ModuleExports.isMethod({ type: "MethodDefinition", kind: "get" })).toBe(true)
    expect(ModuleExports.isMethod({ type: "MethodDefinition", kind: "constructor" })).toBe(false)
    expect(ModuleExports.isMethod({ type: "TSAbstractMethodDefinition", kind: "method" })).toBe(
      true,
    )
    expect(ModuleExports.isMethod(value("ArrowFunctionExpression"))).toBe(true)
    expect(ModuleExports.isMethod(value("FunctionExpression"))).toBe(true)
    expect(ModuleExports.isMethod(value("Literal"))).toBe(false)
    expect(ModuleExports.isMethod({ type: "PropertyDefinition", value: null })).toBe(false)
    expect(ModuleExports.isMethod({ type: "StaticBlock" })).toBe(false)
  })

  it("names class members", () => {
    expect(ModuleExports.memberName({ key: { type: "PrivateIdentifier", name: "x" } })).toBeNull()
    expect(
      ModuleExports.memberName({ computed: false, key: { type: "Identifier", name: "x" } }),
    ).toBe("x")
    expect(ModuleExports.memberName({ computed: true, key: { type: "Literal", value: 1 } })).toBe(
      "1",
    )
    expect(
      ModuleExports.memberName({ computed: true, key: { type: "Identifier", name: "k" } }),
    ).toBeNull()
  })
})
