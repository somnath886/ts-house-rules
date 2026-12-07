import { describe, expect, it } from "vitest"
import { DocsExports } from "./docs-exports.mjs"
import { DocsShapes } from "./docs-shapes.mjs"

const parser = DocsExports.parser()
const shapes = (code, file = "x.ts") =>
  Object.fromEntries(
    DocsShapes.of(DocsExports.parse(code, file, parser), file).map((shape) => [shape.name, shape]),
  )
const render = (signatures) => signatures.map((params) => DocsShapes.render(params))

describe("DocsShapes.of", () => {
  it("sorts exports into consts, schemas, functions, classes and types", () => {
    const found = shapes(
      [
        'import { z } from "zod"',
        "export const LIMIT = 3, NAMES = ['a'] as const",
        "export const { left, right } = { left: 1, right: 2 }",
        "export const fn = (a: number, b = 2) => a + b",
        "export const ItemSchema = z.object({ id: z.string(), note: z.string().optional() }).strict()",
        "export const LooseSchema = z.union([z.string(), z.number()])",
        "export const Kept = z.object({ a: z.string() }) satisfies unknown",
        "export function run(text: string, ...rest: string[]): void {}",
        "export class Store { static of(x: number) { return x } }",
        "export interface Shape { a: number; b?: string; c(): void }",
        "export type Alias = Readonly<{ d: number }>",
        "export type Union = 'a' | 'b'",
        "export enum Mode { On, Off }",
        "export { other } from './other'",
      ].join("\n"),
    )
    expect(
      Object.fromEntries(Object.entries(found).map(([name, shape]) => [name, shape.kind])),
    ).toEqual({
      LIMIT: "const",
      NAMES: "const",
      left: "const",
      right: "const",
      fn: "function",
      ItemSchema: "schema",
      LooseSchema: "schema",
      Kept: "schema",
      run: "function",
      Store: "class",
      Shape: "type",
      Alias: "type",
      Union: "type",
      Mode: "type",
      other: "other",
    })
    expect([...found.ItemSchema.keys]).toEqual(["id", "note"])
    expect(found.LooseSchema.keys).toBe(null)
    expect([...found.Kept.keys]).toEqual(["a"])
    expect(Object.fromEntries(found.Shape.keys)).toEqual({ a: false, b: true, c: false })
    expect(Object.fromEntries(found.Alias.keys)).toEqual({ d: false })
    expect(found.Union.keys).toBe(null)
    expect([...found.Mode.keys.keys()]).toEqual(["On", "Off"])
    expect(render(found.fn.signatures)).toEqual(["(a, b?)"])
    expect(render(found.run.signatures)).toEqual(["(text, ...rest)"])
  })

  it("keeps overload signatures and drops the implementation", () => {
    const found = shapes(
      [
        "export function pick(a: string): string",
        "export function pick(a: number, b: number): number",
        "export function pick(a: unknown, b?: unknown) { return a }",
      ].join("\n"),
    )
    expect(render(found.pick.signatures)).toEqual(["(a)", "(a, b)"])
  })

  it("reads components, their props from the props type, and memo-wrapped ones", () => {
    const found = shapes(
      [
        "export type CardProps = { readonly title: string; readonly onOpen?: () => void }",
        "export function Card({ title, ...rest }: CardProps) { return <p>{title}</p> }",
        "export const Row = memo(function Row(props: { label: string } & CardProps) { return null })",
        "export function Bare({ a, b }) { return null }",
        "export function helper(_unused: number) { return 1 }",
      ].join("\n"),
      "Card.tsx",
    )
    expect(found.Card.kind).toBe("component")
    expect(render(found.Card.signatures)).toEqual(["({ rest, title })"])
    expect(found.Card.props).toEqual(["title", "onOpen"])
    expect(found.Row.kind).toBe("component")
    expect(found.Row.props).toEqual(["label", "title", "onOpen"])
    expect(found.Bare.props).toEqual(["a", "b"])
    expect(found.helper.kind).toBe("function")
    expect(render(found.helper.signatures)).toEqual(["(unused)"])
  })

  it("lists a class's public members with method signatures", () => {
    const { Store } = shapes(
      [
        "export class Store {",
        "  static readonly LIMIT = 3",
        "  readonly transport: Transport = (request) => request",
        "  readonly on = (event: string) => event",
        "  #secret = 1",
        "  private hidden() {}",
        "  protected guarded() {}",
        "  constructor(readonly id: string, private store: Map<string, number>) {}",
        "  get size() { return 1 }",
        "  of(plan: Plan, { a, b }: Opts = {}) {}",
        "}",
      ].join("\n"),
    )
    expect([...Store.members.keys()]).toEqual([
      "LIMIT",
      "transport",
      "on",
      "id",
      "constructor",
      "size",
      "of",
    ])
    const methods = [...Store.members.values()].filter((member) => member.method)
    expect(methods.map((member) => [member.name, render(member.signatures)])).toEqual([
      ["on", ["(event)"]],
      ["constructor", ["(id, store)"]],
      ["of", ["(plan, { a, b }?)"]],
    ])
  })
})

describe("DocsShapes.block", () => {
  it("parses declaration-only blocks, retrying as ambient declarations", () => {
    expect(DocsShapes.block("class A {\n  static of(x: T): T\n}", parser).program).toBeTruthy()
    expect(DocsShapes.block("function f(a?: string): void", parser).program).toBeTruthy()
    expect(DocsShapes.block("const A: 1", parser).program).toBeTruthy()
  })

  it("returns the parser's message for a block that does not parse", () => {
    expect(DocsShapes.block('const A: readonly ["a", ...]', parser).error).toMatch(/expected/)
  })
})
