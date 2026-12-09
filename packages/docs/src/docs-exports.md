# docs-exports.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). Matches a doc's headings with
its source's exports, both ways: headings that describe something the source
no longer exports (`stale`), and exports or public methods the doc leaves out
(`uncovered`). Together they keep the `.md` and the code in step; the format
of each section is `docs-format.mjs`'s job.

It reuses `ModuleExports` (`module-exports.mjs`) and the typescript-eslint
parser (the `typescript-eslint` peer dependency), so "export" means exactly
what the house lint rules mean by it. `uncovered` takes the accepted
code-block languages, and `.js` files parse with JSX on.

## `DocsExports`

Lists exports and doc headings and compares them. Only `parse` throws.

```ts
class DocsExports {
  static HEADING: RegExp
  static JSX: RegExp
  static parser(): Parser
  static parse(code: string, filePath: string, parser?: Parser): Program
  static hasHeading(markdown: string, name: string): boolean
  static mentions(markdown: string, name: string): boolean
  static headings(markdown: string): string[]
  static names(program: Program): {
    exports: Set<string>
    members: Map<string, Set<string>>
    open: boolean
  }
  static known(heading: string, names: Names): boolean
  static stale(markdown: string, program: Program): string[]
  static uncovered(
    markdown: string,
    program: Program,
    languages?: Set<string>,
    constantsBlock?: boolean,
  ): string[]
}
```

- `HEADING`: a level-two heading that starts with a code span.
- `JSX`: a `.tsx`, `.jsx` or `.js` path, parsed with JSX enabled.
- `parser()`: the typescript-eslint parser (`tseslint.parser`).
- `parse(code, filePath, parser)`: an ESTree program.
  - `code`: the source text.
  - `filePath`: picks JSX parsing (`JSX`) and is named in parser errors.
  - `parser`: default `parser()`.
  - Throws on a syntax error.
- `hasHeading(markdown, name)`: some line starts with ``## `name` ``; trailing text such as
  "(default export)" is allowed.
  - `markdown`: the doc.
  - `name`: an export name.
- `mentions(markdown, name)`: `name` appears as a whole identifier inside a single-line backtick
  span (`Class.method()` counts for `method`).
  - `markdown`: the doc.
  - `name`: a member name.
- `headings(markdown)`: the names of level-two headings that start with a code span
  (``## `Name` ``, `HEADING`), in order. Section headings (`## Tests`, `## Security`,
  `## Constants`) are not names.
  - `markdown`: the doc.
- `names(program)`: exported names (`ModuleExports.of`), the member names of each exported
  class (fields, methods, accessors; private and static included, `#private` excluded), and
  `open` when the module has an `export * from`.
  - `program`: the parsed source.
- `known(heading, names)`: whether a heading names an export. The call signature is dropped
  first (`wallet(text, input)` → `wallet`). `Owner.member` needs `member` on the exported class
  `Owner`; when `Owner` is exported but not a class (an object, a namespace), the owner being
  exported is enough.
  - `heading`: a name from `headings`.
  - `names`: from `names`.
- `stale(markdown, program)`: the headings that are not `known`. A module with `export *` is not
  judged, since its exports cannot be listed here.
  - `markdown`: the doc.
  - `program`: the parsed source.
- `uncovered(markdown, program, languages, constantsBlock)`: what the doc leaves out: exports without a heading
  (`hasHeading`; a default export uses its local name, or `default` when anonymous;
  `export * from` needs none) that are not declared in the `## Constants` code block
  (`DocsSections.constantNames`), and public class methods
  (`ModuleExports.publicMethods`: methods, accessors and function-valued properties,
  `#private` and TS `private`/`protected` left out) never `mentions`ed, reported as
  `Class.method`.
  - `markdown`: the doc.
  - `program`: the parsed source.
  - `languages`: the fence languages of the Constants block; default `DocsSections.LANGUAGES`.
  - `constantsBlock`: whether a name in the `## Constants` block counts as documented; default
    `true`. The `headings` format (`DocsProfile`) passes `false`: every const needs a heading.

Used by: `docs-findings.mjs` (`stale`, `uncovered`, `parse`) and `docs-shapes.mjs` (`parse`).

## Tests

`docs-exports.test.mjs`: heading extraction, export and member collection, stale detection for
a removed export, a removed class member, a call signature heading and a non-class owner, the
`export *` opt-out, heading and mention matching, uncovered exports and methods (a class
expression, an accessor, a function-valued property, an anonymous default), a const covered by
the Constants block, TSX, JSX in `.js` and `.jsx`, and a language set that refuses a `js`
Constants block.
