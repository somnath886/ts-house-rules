# suppressions.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The only comments allowed
in the code roots are two suppression directives, and only when the sibling
`.md` lists them under `## Suppressions`. This class parses both sides; the
`no-comments` rule and the repo check share it. Ported from
oi-frontend-toolkit `eslint-rules/conventions/suppressions.mjs`, with the
locked prefix made an option.

## `HouseSuppressions`

Parses suppression directives in comments and the `## Suppressions` list
in a doc, and decides whether a directive is allowed.

```ts
class HouseSuppressions {
  static TS_DIRECTIVE: string
  static section(markdown: string | null): string | null
  static directive(body: string): { kind: "ts" | "eslint"; names: string[] } | null
  static entries(section: string | null): string[]
  static locked(name: string, prefix: string): boolean
  static allows(body: string, markdown: string | null, prefix: string): boolean
  static readDoc(docPath: string): string | null
}
```

Parameters: `body` is a comment without its delimiters, `markdown` the
sibling doc's text, `prefix` the `suppressionPrefix` setting (`house/` by
default). None of the methods throws.

- `TS_DIRECTIVE`: `@ts-expect-error`.
- `section(markdown)`: the text between a `## Suppressions` line and the
  next level one or two heading; `null` without one or for a non-string.
  - `markdown`: the sibling doc's text, or `null`.
- `directive(body)`: parses a comment body: `@ts-expect-error` with an
  optional description, or `eslint-disable-next-line a, b/c` with an optional
  ` -- reason`. A bare `eslint-disable-next-line`, `eslint-disable`,
  `@ts-ignore` and everything else give `null`.
  - `body`: a comment without its delimiters.
- `entries(section)`: the names a section declares: each list item (`-`,
  `*`, `+`, `1.`, `1)`, any indent) whose text starts with a backticked
  token. Prose and fenced blocks declare nothing.
  - `section`: a `section` result; `null` gives `[]`.
- `locked(name, prefix)`: `name` starts with `prefix`; such rules are never
  suppressible.
  - `name`: a rule name from a directive.
  - `prefix`: the `suppressionPrefix` setting.
- `allows(body, markdown, prefix)`: the body is a directive, none of its
  names is locked, and each name equals an entry exactly.
  - `body`: a comment without its delimiters.
  - `markdown`: the sibling doc's text, or `null`.
  - `prefix`: the `suppressionPrefix` setting (`house/` by default).
- `readDoc(docPath)`: the file's text, or `null` when it cannot be read.
  - `docPath`: the absolute path of the sibling doc.

## Security

Locked rules stay unsuppressible whatever the doc lists, and only list items
count, because free-text matching accepted prose such as "we never disable
`no-console`" as a licence to disable it.

## Tests

`suppressions.test.mjs`: section bounds, directive forms, entry parsing,
the lock, exact matching and `readDoc`.
