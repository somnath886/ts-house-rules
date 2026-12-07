# docs-sections.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Reads a doc's Markdown
the way the format rules (`docs-format.mjs`) need it: level-two sections outside fenced code,
each section's code blocks, prose and backtick spans, the region of a class member's bullet,
and the consts a `## Constants` block declares. Line based, no Markdown library. Ported from the
oi-frontend-toolkit docs check; the accepted code-block languages became a parameter
(`docs.languages` in the house config).

## `DocsSections`

Splits a doc into sections and answers the questions the format rules ask of one. Pure; never
throws.

```ts
class DocsSections {
  static FENCE: RegExp
  static HEADING: RegExp
  static TOP_ITEM: RegExp
  static SPAN: RegExp
  static DECLARED: RegExp
  static CONSTANTS: "Constants"
  static LANGUAGES: Set<string>
  static items(markdown: string): Item[]
  static nameOf(title: string): string | null
  static parse(markdown: string): Section[]
  static declarationAt(section: Section, languages?: Set<string>): number
  static codeBlocks(section: Section, languages?: Set<string>): CodeItem[]
  static hasProse(section: Section, until?: number): boolean
  static after(section: Section, from?: number): string[]
  static spans(text: string): string[]
  static escape(name: string): string
  static describes(lines: string[], name: string): boolean
  static starts(line: string, owner: string): string | null
  static regions(lines: string[], owner: string, members: string[]): Map<string, string[]>
  static constants(sections: Section[]): Section[]
  static declared(code: string): string[]
  static constantNames(markdown: string, languages?: Set<string>): Set<string>
}
```

- `FENCE`, `HEADING`, `TOP_ITEM`, `SPAN`, `DECLARED`: a fence line (backticks or tildes, three
  or more, with its language), an ATX heading, an unindented list item, a single-line backtick
  span, and a `const`, `let` or `var` line (optionally `export` or `declare`).
- `CONSTANTS`: the title of the one constants section.
- `LANGUAGES`: the default fence languages that hold a declaration: `ts`, `tsx`, `mts`, `cts`,
  `typescript`, `js`, `jsx`, `mjs`, `cjs`, `javascript`.
- `items(markdown)`: the doc as `{ kind: "line", text }`, `{ kind: "heading", level, text }` and
  `{ kind: "code", lang, text }` items. A fence closes only on a bare fence of the same character
  at least as long; an unclosed fence runs to the end.
  - `markdown`: the whole doc.
- `nameOf(title)`: the export a heading names: its leading backtick span without a call signature
  (`` `wallet(text, input)` `` gives `wallet`), or `null` for a plain title such as `Tests`.
  - `title`: the heading text after `## `.
- `parse(markdown)`: the level-two sections in order, each `{ title, name, items }` (`name` from
  `nameOf`). Text before the first one and the H1 are dropped; deeper headings stay inside.
  - `markdown`: the whole doc.
- `declarationAt(section, languages)`: the index of the first code item whose language is in
  `languages`, or `-1`.
  - `section`: one section from `parse`.
  - `languages`: the accepted fence languages, lower case; default `LANGUAGES`.
- `codeBlocks(section, languages)`: every code item in `languages`.
  - `section`: one section from `parse`.
  - `languages`: the accepted fence languages; default `LANGUAGES`.
- `hasProse(section, until)`: whether a non-blank text line (a paragraph, list or table line; not
  a heading) comes before index `until`.
  - `section`: one section from `parse`.
  - `until`: an item index; default `declarationAt`. `-1` means the whole section.
- `after(section, from)`: the text and heading lines after item `from`, code left out.
  - `section`: one section from `parse`.
  - `from`: an item index; default `declarationAt`. `-1` gives the whole section.
- `spans(text)`: the trimmed contents of the backtick spans in `text`.
  - `text`: one line.
- `escape(name)`: `name` with regular-expression characters escaped.
  - `name`: an identifier.
- `describes(lines, name)`: whether a span is the name on its own: `name`, `name?`, `...name`, or
  `name` followed by `(`, `:`, `=`, `<` or a space. A span such as `keeps(column, used)` names
  `keeps`, not `used`.
  - `lines`: the prose to search.
  - `name`: a parameter or prop name.
- `starts(line, owner)`: the member a line opens: an unindented list item or a `###` to `######`
  heading whose first span begins with a member name, optionally after `static` or `owner.`;
  `new owner(` opens `constructor`. `null` for any other line.
  - `line`: one line of a class section.
  - `owner`: the class name.
- `regions(lines, owner, members)`: for each member opened by `starts`, the lines under it until
  the next member or heading. Indented parameter bullets never open a member, so a parameter
  named like a member (`set`) stays in its method's region.
  - `lines`: the prose after the class's code block.
  - `owner`: the class name.
  - `members`: the public member names that may open a region.
- `constants(sections)`: the sections titled `CONSTANTS`.
  - `sections`: the doc's sections.
- `declared(code)`: the names a code block declares with `const`, `let` or `var`, in order.
  - `code`: a code block's text.
- `constantNames(markdown, languages)`: every name `declared` in the code blocks of the
  `## Constants` sections. `DocsExports.uncovered` counts these consts as documented.
  - `markdown`: the whole doc.
  - `languages`: the accepted fence languages; default `LANGUAGES`.

## Tests

`docs-sections.test.mjs`: sections outside fences (a nested four-backtick fence holding a fake
heading), named and plain titles, an unclosed fence; the declaration block skipping other
languages; prose before the block; the lines after it; which spans describe a name; member
regions with an indented parameter named like a member; heading, owner and constructor starts;
the declared consts; a language set that refuses a `js` block.
