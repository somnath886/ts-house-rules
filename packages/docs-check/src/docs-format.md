# docs-format.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). The mechanical rules of
the house doc format (H1 file name, `Layer:` paragraph, one `## Constants` block, then one
section per export with a description, a declaration code block and its parameters) that
`house-docs-check` enforces on every doc with a source. Barrels (`docs.barrels`, `index` by
default) only list modules and are skipped. An export with no section at all is left to
`DocsExports.uncovered`; a re-export is never judged here. Ported from the oi-frontend-toolkit
docs check; the barrel names and code-block languages became options.

## `DocsFormat`

Runs the format rules on one doc and returns one finding per problem, each naming the doc, the
export (or `Class.method`), the rule and what is missing. Never throws on a parsed source.

```ts
class DocsFormat {
  static RULES: string[]
  static SECTIONED: Set<string>
  static BARRELS: string[]
  static isBarrel(source: string, barrels?: string[]): boolean
  static line(finding: Finding): string
  static list(names: string[]): string
  static check({
    doc,
    source,
    markdown,
    program,
    parser,
    languages,
    barrels,
  }: FormatInput): Finding[]
  static constants(
    shapes: Shape[],
    sections: Section[],
    report: Report,
    languages?: Set<string>,
  ): void
  static section(
    shape: Shape,
    section: Section,
    memberSections: MemberSection[],
    parser: Parser,
    report: Report,
    languages?: Set<string>,
    declared?: Declared,
  ): void
  static found(shape: Shape, program: Program): Declaration[]
  static signature(shape: Shape, program: Program, report: Report, declared?: Declared): void
  static classSignature(shape: Shape, found: Declaration[], report: Report): void
  static functionSignature(
    name: string,
    signatures: Param[][],
    found: Declaration[],
    report: Report,
    declared?: Declared,
  ): void
  static compare(name: string, source: Param[][], written: Param[][], report: Report): void
  static typeSignature(
    shape: Shape,
    found: Declaration[],
    report: Report,
    declared?: Declared,
  ): void
  static params(
    shape: Shape,
    after: string[],
    memberSections: MemberSection[],
    report: Report,
  ): void
}
```

The rules (`RULES`):

| Rule                 | Fails when                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constants`          | an exported const (not a class, function, component or zod schema) has its own ``## `NAME` `` heading or is not declared (`const NAME`) in the `## Constants` code block; that section has no or several code blocks, or appears twice; it declares a name that is not an exported const; or the file exports no const and still has one |
| `description`        | an export section has no prose (paragraph, list or table line) before its code block                                                                                                                                                                                                                                                     |
| `codeblock`          | an export section (class, function, component, interface, type, schema) has no code block in an accepted language                                                                                                                                                                                                                        |
| `codeblock-unparsed` | that block does not parse with the typescript-eslint parser                                                                                                                                                                                                                                                                              |
| `signature`          | the block does not declare the export, or a class's public members (fields and methods, static or not), a method's or function's parameter names, order and optional marks, a component's destructured prop names, or a type's top-level property names (and optional marks) differ from the source                                      |
| `params`             | a parameter (or a destructured key) of a function or public method, or a prop of a component's props type, is not named in its own backtick span after the code block                                                                                                                                                                    |

`Declared` is the map `DocsShapes.declarations` returns.

Types in the block are never compared, only names; a block may simplify them. A zod schema's
block must write out the inferred object type (a type alias or interface named like the schema,
with or without `Schema`, or else the block's first one); its keys are compared without optional
marks. A type that is not an object (a union, a mapped type) only has to be declared. Names in
a block resolve against the block's own declarations first, then the source's, so a block may
write `Base & { extra: string }` or `Pick<Base, "a">` without repeating `Base`. When part of a
type cannot be read (it comes from another file), the names that can be read are still
compared: properties the source has are reported missing only when the block's type is fully
read, and properties the block adds are reported only when the source's type is; a block that
leaves part unread for a type the source spells out does not write out its properties. A
`memo` or `forwardRef` component is checked against the function it wraps (`DocsShapes.wrapped`),
and a block may declare it as a function, a function-typed `const`, or a wrapped function.

- `SECTIONED`: the shape kinds that need their own section.
- `BARRELS`: the default barrel base names, `["index"]`.
- `isBarrel(source, barrels)`: whether the source's base name (without its extension) is a
  barrel name.
  - `source`: the source path.
  - `barrels`: the barrel base names; default `BARRELS`.
- `line(finding)`: the printed line, `<rule> <doc> <name>: <message>`, for example
  ``params src/rows/plan-compact.md PlanCompact.keeps: `used` not described``.
  - `finding`: one finding.
- `list(names)`: the names in backticks, comma separated.
  - `names`: names to print.
- `check({ doc, source, markdown, program, parser, languages, barrels })`: every finding of one
  doc, in rule order per export; `[]` for a barrel.
  - `doc`: the doc's path, printed in each finding.
  - `source`: the source's path; decides barrels and TSX components.
  - `markdown`: the doc's text.
  - `program`: the parsed source.
  - `parser`: `DocsExports.parser()`, for the code blocks.
  - `languages`: the accepted fence languages; default `DocsSections.LANGUAGES`.
  - `barrels`: the barrel base names; default `BARRELS`.
- `constants(shapes, sections, report, languages)`: the `constants` rule.
  - `shapes`: the source's `DocsShapes.of`.
  - `sections`: the doc's `DocsSections.parse`.
  - `report`: called as `report(rule, name, message)` for each finding.
  - `languages`: the accepted fence languages.
- `section(shape, section, memberSections, parser, report, languages, declared)`:
  `description`, `codeblock`, `codeblock-unparsed`, `signature` and `params` for one export.
  Without a code block, the parameters are looked for in the whole section.
  - `shape`: the export's shape.
  - `section`: its ``## `Name` `` section.
  - `memberSections`: its ``## `Name.member` `` sections, whose text counts for that member.
  - `parser`: the typescript-eslint parser.
  - `report`: the finding callback.
  - `languages`: the accepted fence languages.
  - `declared`: the source's `DocsShapes.declarations`; default empty.
- `found(shape, program)`: the block's declarations of the export (for a schema, its type).
  - `shape`: the export's shape.
  - `program`: the parsed code block.
- `signature(shape, program, report, declared)`: dispatches the `signature` rule by kind.
  - `shape`: the export's shape.
  - `program`: the parsed code block.
  - `report`: the finding callback.
  - `declared`: the source's declarations, merged under the block's for name lookups.
- `classSignature(shape, found, report)`: public members both ways, then each method's
  parameters.
  - `shape`: a class shape.
  - `found`: the block's declarations of it.
  - `report`: the finding callback.
- `functionSignature(name, signatures, found, report, declared)`: the block's function, arrow
  `const`, function-typed `const` or wrapped function against the source's signatures.
  - `name`: the export.
  - `signatures`: the source's parameter lists.
  - `found`: the block's declarations of it.
  - `report`: the finding callback.
  - `declared`: the names a wrapper call follows.
- `compare(name, source, written, report)`: one finding when the rendered parameter lists differ
  (overloads compared as a sorted set).
  - `name`: the export or `Class.method`.
  - `source`: the source's parameter lists.
  - `written`: the block's parameter lists.
  - `report`: the finding callback.
- `typeSignature(shape, found, report, declared)`: missing and extra property names, and changed
  optional marks (only where both sides know the mark), within what both sides can read.
  - `shape`: a type or schema shape.
  - `found`: the block's declarations.
  - `report`: the finding callback.
  - `declared`: the names the block's type resolves against.
- `params(shape, after, memberSections, report)`: the `params` rule. A method's parameters must
  be described in its own region (`DocsSections.regions`: the lines under its unindented bullet
  or `###` heading, plus its member section); a method with no bullet is looked up in all the
  prose after the block.
  - `shape`: the export's shape.
  - `after`: the prose after the code block.
  - `memberSections`: its member sections.
  - `report`: the finding callback.

## Tests

`docs-format.test.mjs`: a conforming class, function, component, consts, type and schema pass,
and barrels are skipped; then each rule's failures: a const with its own heading, left out or
stray, a Constants section with no or two blocks, twice, or with no const exported; a missing
description; no code block; a block that does not parse; class members missing or extra;
parameter names, order and optional marks; a component written with `props`; property names
and marks of a type, a schema written as `z.infer` and one with no type; a non-object type; a method parameter
missing, or only described under another method; a member section; a function key and a
component prop left out; a function without parameters; configured barrel names and code-block
languages; intersections and `Pick` resolved against the source, partly unread types on either
side; a `memo`-wrapped component against its function's props, written as a function or as a
wrapped function.
