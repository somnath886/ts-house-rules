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

  it("follows memo and forwardRef to the named function in the same file", () => {
    const found = shapes(
      [
        'import { forwardRef, memo } from "react"',
        "export type CardProps = { title: string; note?: string }",
        "function CardBase({ title, note }: CardProps) { return null }",
        "export const Card = memo(CardBase)",
        "export const Held = React.memo(CardBase)",
        "const FieldBase = forwardRef(function Field(props: CardProps, ref) { return null })",
        "export const Field = memo(FieldBase)",
        "export const Nested = memo(forwardRef((props: { open: boolean }, ref) => null))",
        "export const Plain = forwardRef(function Plain({ a }: { a: number }, ref) { return null })",
        "const A = memo(B)",
        "const B = memo(A)",
        "export const Loop = memo(A)",
        "export const Missing = memo(Elsewhere)",
        "export const Styled = styled(CardBase)",
      ].join("\n"),
      "Card.tsx",
    )
    expect(found.Card.kind).toBe("component")
    expect(found.Card.props).toEqual(["title", "note"])
    expect(render(found.Card.signatures)).toEqual(["({ note, title })"])
    expect(found.Held.kind).toBe("component")
    expect(found.Field.props).toEqual(["title", "note"])
    expect(render(found.Field.signatures)).toEqual(["(props, ref)"])
    expect(found.Nested.props).toEqual(["open"])
    expect(found.Plain.props).toEqual(["a"])
    expect(found.Loop.kind).toBe("const")
    expect(found.Missing.kind).toBe("const")
    expect(found.Styled.kind).toBe("const")
  })

  it("reads intersections, Pick and Omit of local types, and marks what it cannot see as open", () => {
    const found = shapes(
      [
        'import type { Outside } from "./outside"',
        "type Base = { a: string; b?: number }",
        "interface Extra { c: boolean }",
        "export type Joined = Base & Extra & { d?: string }",
        "export type Partly = Outside & { e: string }",
        "export type Picked = Pick<Base, 'a' | 'b'>",
        "export type PickedOut = Pick<Outside, 'x'>",
        "export type Omitted = Omit<Base & Extra, 'b'>",
        "export type OmittedOut = Omit<Outside, 'x'>",
        "export type Keyed = Pick<Base, keyof Base>",
        "export type Self = Self & { f: string }",
        "export type Wrapped = Readonly<Base>",
      ].join("\n"),
    )
    const keys = (name) => Object.fromEntries(found[name].keys)
    expect(keys("Joined")).toEqual({ a: false, b: true, c: false, d: true })
    expect(found.Joined.open).toBe(false)
    expect(keys("Partly")).toEqual({ e: false })
    expect(found.Partly.open).toBe(true)
    expect(keys("Picked")).toEqual({ a: false, b: true })
    expect(keys("PickedOut")).toEqual({ x: null })
    expect(found.PickedOut.open).toBe(false)
    expect(keys("Omitted")).toEqual({ a: false, c: false })
    expect(found.OmittedOut.keys).toBe(null)
    expect(found.Keyed.keys).toBe(null)
    expect(keys("Self")).toEqual({ f: false })
    expect(found.Self.open).toBe(true)
    expect(keys("Wrapped")).toEqual({ a: false, b: true })
  })

  it("reads a component's props through an intersection, adding the parameter names when open", () => {
    const found = shapes(
      [
        'import type { Outside } from "./outside"',
        "type Base = { a: string }",
        "export function Closed(props: Base & { b: string }) { return null }",
        "export function Open({ a, ...rest }: Outside & { b: string }) { return null }",
        "export function Unknown(props: Outside) { return null }",
      ].join("\n"),
      "x.tsx",
    )
    expect(found.Closed.props).toEqual(["a", "b"])
    expect(found.Open.props).toEqual(["b", "a", "rest"])
    expect(found.Unknown.props).toEqual(["props"])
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
