import { describe, expect, it } from "vitest"
import { DocsExports } from "./docs-exports.mjs"
import { DocsFormat } from "./docs-format.mjs"

const parser = DocsExports.parser()
const check = (code, markdown, source = "pkg/x.ts") =>
  DocsFormat.check({
    doc: "pkg/x.md",
    source,
    markdown,
    program: DocsExports.parse(code, source, parser),
    parser,
  }).map((finding) => DocsFormat.line(finding))
const doc = (...parts) => ["# x.ts", "", "Layer: test.", "", ...parts, ""].join("\n")
const ts = (...lines) => ["```ts", ...lines, "```"].join("\n")

const CLASS = [
  "export class Store {",
  "  static readonly LIMIT = 3",
  "  static of(plan: Plan): Plan { return plan }",
  "  static keeps(column: Column, used: Set<string>): boolean { return true }",
  "  private static hidden(x: number) { return x }",
  "}",
].join("\n")

const CLASS_DOC = doc(
  "## `Store`",
  "",
  "Keeps plans.",
  "",
  ts(
    "class Store {",
    "  static readonly LIMIT: number",
    "  static of(plan: Plan): Plan",
    "  static keeps(column: Column, used: Set<string>): boolean",
    "}",
  ),
  "",
  "- `LIMIT`: three.",
  "- `of(plan)`: one plan.",
  "  - `plan`: the plan.",
  "- `keeps(column, used)`: whether it stays.",
  "  - `column`: the column.",
  "  - `used`: used keys.",
)

describe("DocsFormat on a conforming doc", () => {
  it("passes a class with every member, parameter and description", () => {
    expect(check(CLASS, CLASS_DOC)).toEqual([])
  })

  it("passes a function, a component, consts, a type and a schema", () => {
    const code = [
      'import { z } from "zod"',
      "export const MAX = 3",
      "export const NAMES = ['a'] as const",
      "export function read(text: string, limits?: Limits): Rows { return [] }",
      "export type CardProps = { readonly title: string; readonly onOpen?: () => void }",
      "export function Card({ title, onOpen }: CardProps) { return <p>{title}</p> }",
      "export const ItemSchema = z.object({ id: z.string(), note: z.string().optional() })",
    ].join("\n")
    const markdown = doc(
      "## Constants",
      "",
      "- `MAX`: the most.",
      "",
      ts("const MAX: 3", 'const NAMES: readonly ["a", ...]'),
      "",
      "## `read`",
      "",
      "Reads rows.",
      "",
      ts("function read(text: string, limits?: Limits): Rows"),
      "",
      "### Parameters",
      "",
      "- `text`: the text.",
      "- `limits`: the limits.",
      "",
      "## `CardProps`",
      "",
      "The props.",
      "",
      ts("type CardProps = { title: string; onOpen?: () => void }"),
      "",
      "## `Card`",
      "",
      "A card.",
      "",
      "```tsx",
      "function Card({ title, onOpen }: CardProps): JSX.Element",
      "```",
      "",
      "### Props",
      "",
      "- `title`: the title.",
      "- `onOpen()`: opens it.",
      "",
      "## `ItemSchema`",
      "",
      "The item's schema.",
      "",
      ts("type Item = { id: string; note?: string }"),
    )
    expect(check(code, markdown, "pkg/x.tsx")).toEqual([])
  })

  it("skips barrels", () => {
    expect(
      check("export const A = 1\nexport function f(a) {}", "# index.ts\n", "pkg/index.ts"),
    ).toEqual([])
  })
})

describe("DocsFormat constants", () => {
  it("fails a const with its own heading, a const left out and a stray const", () => {
    const code = "export const A = 1\nexport const B = 2\nexport const C = 3"
    const markdown = doc(
      "## Constants",
      "",
      ts("const A: 1", "const D: 4"),
      "",
      "## `B`",
      "",
      "Bee.",
    )
    expect(check(code, markdown)).toEqual([
      "constants pkg/x.md B: has its own heading; move it into the `## Constants` code block",
      "constants pkg/x.md C: not declared in the `## Constants` code block",
      "constants pkg/x.md D: in `## Constants` but not an exported const",
    ])
  })

  it("fails a Constants section with no or two code blocks, or two sections", () => {
    const code = "export const A = 1"
    expect(check(code, doc("## Constants", "", "- `A`: one."))).toEqual([
      "constants pkg/x.md Constants: no code block",
      "constants pkg/x.md A: not declared in the `## Constants` code block",
    ])
    expect(check(code, doc("## Constants", "", ts("const A: 1"), "", ts("const A: 1")))).toEqual([
      "constants pkg/x.md Constants: 2 code blocks; list every const in one",
    ])
    expect(check(code, doc("## Constants", "", ts("const A: 1"), "", "## Constants"))).toEqual([
      "constants pkg/x.md Constants: more than one `## Constants` section",
    ])
  })

  it("fails a Constants section when the source exports no const", () => {
    expect(check("export type A = string", doc("## Constants", "", ts("const A: 1")))).toEqual([
      "constants pkg/x.md Constants: the source exports no const; remove `## Constants`",
    ])
  })
})

describe("DocsFormat description and codeblock", () => {
  it("fails a section with no prose before its code block", () => {
    const markdown = CLASS_DOC.replace("Keeps plans.\n", "")
    expect(check(CLASS, markdown)).toEqual([
      "description pkg/x.md Store: no description before the code block",
    ])
  })

  it("fails a section with no ts code block, judging parameters on the whole section", () => {
    const code = "export function f(a: number) {}\nexport type T = { a: number }"
    const markdown = doc(
      "## `f`",
      "",
      "Does `a`.",
      "",
      "```sh",
      "f 1",
      "```",
      "",
      "## `T`",
      "",
      "A type.",
    )
    expect(check(code, markdown)).toEqual([
      "codeblock pkg/x.md f: no code block with its declaration",
      "codeblock pkg/x.md T: no code block with its declaration",
    ])
  })

  it("reports a code block that does not parse", () => {
    const markdown = doc("## `T`", "", "A type.", "", ts("type T = { a: ... }"))
    expect(check("export type T = { a: number }", markdown)).toEqual([
      "codeblock-unparsed pkg/x.md T: the code block does not parse: Type expected.",
    ])
  })
})

describe("DocsFormat signature", () => {
  it("fails a class block missing a public member or naming one the source lacks", () => {
    const markdown = CLASS_DOC.replace(
      "  static readonly LIMIT: number\n",
      "  static gone(): void\n",
    )
    expect(check(CLASS, markdown)).toEqual([
      "signature pkg/x.md Store: public members missing from the code block: `LIMIT`",
      "signature pkg/x.md Store: the code block names members the source has not publicly: `gone`",
    ])
  })

  it("fails a method or function whose parameter names, order or optional marks differ", () => {
    const markdown = CLASS_DOC.replace(
      "static keeps(column: Column, used: Set<string>)",
      "static keeps(used: Set<string>, column?: Column)",
    )
    expect(check(CLASS, markdown)).toEqual([
      "signature pkg/x.md Store.keeps: parameters (used, column?) in the doc, (column, used) in the source",
    ])
    const fn = "export function f(a: number, b = 1) {}"
    const fnDoc = (signature) =>
      doc("## `f`", "", "Adds.", "", ts(signature), "", "- `a`: one.", "- `b`: two.")
    expect(check(fn, fnDoc("function f(a: number, b?: number): number"))).toEqual([])
    expect(check(fn, fnDoc("function f(a: number, b: number): number"))).toEqual([
      "signature pkg/x.md f: parameters (a, b) in the doc, (a, b?) in the source",
    ])
    expect(check(fn, fnDoc("type f = number"))).toEqual([
      "signature pkg/x.md f: the code block does not declare `f` as a function",
    ])
    expect(check(fn, fnDoc("function g(a: number, b?: number): number"))).toEqual([
      "signature pkg/x.md f: the code block does not declare `f`",
    ])
  })

  it("compares a component's destructured props by name", () => {
    const code =
      "export function Card({ title, onOpen }: { title: string; onOpen: () => void }) { return null }"
    const markdown = doc(
      "## `Card`",
      "",
      "A card.",
      "",
      ts("function Card(props: CardProps): JSX.Element"),
      "",
      "- `title`: t.",
      "- `onOpen`: o.",
    )
    expect(check(code, markdown, "pkg/Card.tsx")).toEqual([
      "signature pkg/x.md Card: parameters (props) in the doc, ({ onOpen, title }) in the source",
    ])
  })

  it("compares top-level property names and optional marks of types and schema keys", () => {
    const code = [
      'import { z } from "zod"',
      "export interface T { a: number; b?: string }",
      "export const TSchema = z.object({ a: z.number(), c: z.string() })",
    ].join("\n")
    const markdown = doc(
      "## `T`",
      "",
      "A type.",
      "",
      ts("interface T { a?: number; d: string }"),
      "",
      "## `TSchema`",
      "",
      "Its schema.",
      "",
      ts("type T = z.infer<typeof TSchema>"),
    )
    expect(check(code, markdown)).toEqual([
      "signature pkg/x.md T: properties missing from the code block: `b?`",
      "signature pkg/x.md T: the code block has properties the source has not: `d`",
      "signature pkg/x.md T: `a?` in the doc, `a` in the source",
      "signature pkg/x.md TSchema: the code block does not write out its properties",
    ])
  })

  it("resolves intersections and Pick against the source's types, and skips what stays unknown", () => {
    const code = [
      'import type { Outside } from "./outside"',
      "type Base = { a: string }",
      "export type Joined = Base & { b?: number }",
      "export type Partly = Outside & { c: string; d?: number }",
      "export type Written = { e: string }",
      "export type Picked = Pick<Outside, 'f'>",
    ].join("\n")
    const section = (name, block) => doc(`## \`${name}\``, "", "A type.", "", ts(block))
    expect(check(code, section("Joined", "type Joined = Base & { b?: number }"))).toEqual([])
    expect(check(code, section("Joined", "type Joined = Base & { c: number }"))).toEqual([
      "signature pkg/x.md Joined: properties missing from the code block: `b?`",
      "signature pkg/x.md Joined: the code block has properties the source has not: `c`",
    ])
    expect(check(code, section("Partly", "type Partly = Outside & { c: string }"))).toEqual([])
    expect(check(code, section("Partly", "type Partly = { c?: string; z: 1 }"))).toEqual([
      "signature pkg/x.md Partly: properties missing from the code block: `d?`",
      "signature pkg/x.md Partly: `c?` in the doc, `c` in the source",
    ])
    expect(check(code, section("Written", "type Written = Outside & { e: string }"))).toEqual([
      "signature pkg/x.md Written: the code block does not write out its properties",
    ])
    expect(check(code, section("Picked", "type Picked = { f?: string }"))).toEqual([])
    expect(check(code, section("Picked", "type Picked = { g: string }"))).toEqual([
      "signature pkg/x.md Picked: properties missing from the code block: `f`",
      "signature pkg/x.md Picked: the code block has properties the source has not: `g`",
    ])
  })

  it("checks a memo-wrapped component against the props of the function it wraps", () => {
    const code = [
      'import { memo } from "react"',
      "type CardProps = { title: string; onOpen?: () => void }",
      "function CardBase({ title, onOpen }: CardProps) { return null }",
      "export const Card = memo(CardBase)",
    ].join("\n")
    const section = (block, ...bullets) =>
      doc("## `Card`", "", "A card.", "", ts(block), "", ...bullets)
    const block = "function Card({ title, onOpen }: CardProps): JSX.Element"
    expect(check(code, section(block, "- `title`: t.", "- `onOpen`: o."), "pkg/x.tsx")).toEqual([])
    expect(check(code, section(block, "- `title`: t."), "pkg/x.tsx")).toEqual([
      "params pkg/x.md Card: `onOpen` not described",
    ])
    const wrapped = "const Card = memo(function Card({ title, onOpen }: CardProps) {})"
    const bullets = ["- `title`: t.", "- `onOpen`: o."]
    expect(check(code, section(wrapped, ...bullets), "pkg/x.tsx")).toEqual([])
  })

  it("only asks a non-object type to be declared", () => {
    const code = "export type U = 'a' | 'b'"
    expect(check(code, doc("## `U`", "", "One of two.", "", ts("type U = 'a' | 'b'")))).toEqual([])
    expect(check(code, doc("## `U`", "", "One of two.", "", ts("type V = 'a'")))).toEqual([
      "signature pkg/x.md U: the code block does not declare `U`",
    ])
  })

  it("asks a schema's block for a type, and reads keys it cannot know as unchecked", () => {
    const code = 'import { z } from "zod"\nexport const ASchema = z.union([z.string(), z.number()])'
    const section = (block) => doc("## `ASchema`", "", "A or B.", "", ts(block))
    expect(check(code, section("const ASchema: unknown"))).toEqual([
      "signature pkg/x.md ASchema: the code block declares no type for `ASchema`",
    ])
    expect(check(code, section("type A = string | number"))).toEqual([])
  })
})

describe("DocsFormat params", () => {
  it("fails a method parameter that its bullet does not describe", () => {
    const markdown = CLASS_DOC.replace("  - `used`: used keys.\n", "")
    expect(check(CLASS, markdown.replace("  - `used`: used keys.", ""))).toEqual([
      "params pkg/x.md Store.keeps: `used` not described",
    ])
  })

  it("does not let another method's bullet describe a parameter", () => {
    const markdown = CLASS_DOC.replace("  - `plan`: the plan.", "").replace(
      "  - `used`: used keys.",
      "  - `used`: used keys.\n  - `plan`: wrong place.",
    )
    expect(check(CLASS, markdown)).toEqual(["params pkg/x.md Store.of: `plan` not described"])
  })

  it("reads a method's own `## Owner.member` section", () => {
    const markdown =
      CLASS_DOC.replace("  - `used`: used keys.", "") + "\n## `Store.keeps`\n\n- `used`: keys.\n"
    expect(check(CLASS, markdown)).toEqual([])
  })

  it("fails a function parameter or a component prop left out", () => {
    const fn = "export function f({ a, b }: Opts) {}"
    expect(
      check(
        fn,
        doc("## `f`", "", "F.", "", ts("function f({ a, b }: Opts): void"), "", "- `a`: one."),
      ),
    ).toEqual(["params pkg/x.md f: `b` not described"])
    const component = [
      "export type CardProps = { readonly title: string; readonly onOpen?: () => void }",
      "export function Card({ title }: CardProps) { return null }",
    ].join("\n")
    const markdown = doc(
      "## `CardProps`",
      "",
      "Props.",
      "",
      ts("type CardProps = { title: string; onOpen?: () => void }"),
      "",
      "## `Card`",
      "",
      "A card.",
      "",
      ts("function Card({ title }: CardProps): JSX.Element"),
      "",
      "### Props",
      "",
      "- `title`: the title.",
    )
    expect(check(component, markdown, "pkg/Card.tsx")).toEqual([
      "params pkg/x.md Card: `onOpen` not described",
    ])
  })

  it("asks nothing of a function without parameters", () => {
    expect(
      check("export function f() {}", doc("## `f`", "", "F.", "", ts("function f(): void"))),
    ).toEqual([])
  })
})

describe("DocsFormat options", () => {
  it("skips the configured barrel names only", () => {
    expect(DocsFormat.isBarrel("pkg/index.ts")).toBe(true)
    expect(DocsFormat.isBarrel("pkg/index.mjs")).toBe(true)
    expect(DocsFormat.isBarrel("pkg/main.ts")).toBe(false)
    expect(DocsFormat.isBarrel("pkg/main.ts", ["main"])).toBe(true)
    const code = "export const A = 1"
    const run = (barrels) =>
      DocsFormat.check({
        doc: "pkg/main.md",
        source: "pkg/main.ts",
        markdown: "# main.ts\n",
        program: DocsExports.parse(code, "pkg/main.ts", parser),
        parser,
        barrels,
      })
    expect(run(undefined)).toHaveLength(1)
    expect(run(["main"])).toEqual([])
  })

  it("judges code blocks in the configured languages", () => {
    const markdown = doc(
      "## `f`",
      "",
      "F.",
      "",
      "```js",
      "function f(a) {}",
      "```",
      "",
      "- `a`: a.",
    )
    const code = "export function f(a) {}"
    const run = (languages) =>
      DocsFormat.check({
        doc: "pkg/x.md",
        source: "pkg/x.js",
        markdown,
        program: DocsExports.parse(code, "pkg/x.js", parser),
        parser,
        languages,
      }).map((finding) => DocsFormat.line(finding))
    expect(run(undefined)).toEqual([])
    expect(run(new Set(["ts"]))).toEqual([
      "codeblock pkg/x.md f: no code block with its declaration",
    ])
  })
})
