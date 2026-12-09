# suppressions.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The only comments allowed
in the comment roots are two suppression directives, and only when the sibling
`.md` lists them under `## Suppressions`. This class parses both sides; the
`no-comments` rule and the repo check share it. The locked prefixes are an
option (one string or a list, so a project can lock its own rule namespace
beside `house/*`), and so is the list of rules under them that a listed
entry may still suppress.

## `HouseSuppressions`

Parses suppression directives in comments and the `## Suppressions` list
in a doc, and decides whether a directive is allowed.

```ts
class HouseSuppressions {
  static TS_DIRECTIVE: string
  static section(markdown: string | null): string | null
  static directive(body: string): { kind: "ts" | "eslint"; names: string[] } | null
  static disables(body: string): { nextLine: boolean; names: string[] } | null
  static entries(section: string | null): string[]
  static prefixes(prefix: string | string[]): string[]
  static prefixOf(name: string, prefix: string | string[]): string | null
  static covered(name: string, prefix: string | string[]): boolean
  static locked(name: string, prefix: string | string[], suppressible?: string[]): boolean
  static allows(
    body: string,
    markdown: string | null,
    prefix: string | string[],
    suppressible?: string[],
  ): boolean
  static readDoc(docPath: string): string | null
}
```

Parameters: `body` is a comment without its delimiters, `markdown` the
sibling doc's text, `prefix` the `suppressionPrefix` setting (`house/` by
default): one prefix or a list of them, `suppressible` the `suppressible`
setting (`house/no-raw-html` by default). A rule is under the lock when its
name starts with any of the prefixes. An empty list locks nothing; an empty
string, alone or in a list, is a prefix of every name and so locks every
rule. None of the methods throws.

- `TS_DIRECTIVE`: `@ts-expect-error`.
- `section(markdown)`: the text between a `## Suppressions` line and the
  next level one or two heading; `null` without one or for a non-string.
  - `markdown`: the sibling doc's text, or `null`.
- `directive(body)`: parses a comment body: `@ts-expect-error` with an
  optional description, or `eslint-disable-next-line a, b/c` with an optional
  ` -- reason`. A bare `eslint-disable-next-line`, `eslint-disable`,
  `@ts-ignore` and everything else give `null`.
  - `body`: a comment without its delimiters.
- `disables(body)`: reads any ESLint disable directive, allowed or not:
  `eslint-disable`, `eslint-disable-line` or `eslint-disable-next-line`,
  with its rule names (none for a bare directive, which silences every
  rule) and whether it is the next-line form; `null` for anything else.
  The lock outside the comment roots is built on it.
  - `body`: a comment without its delimiters.
- `entries(section)`: the names a section declares: each list item (`-`,
  `*`, `+`, `1.`, `1)`, any indent) whose text starts with a backticked
  token. Prose and fenced blocks declare nothing.
  - `section`: a `section` result; `null` gives `[]`.
- `prefixes(prefix)`: the setting as a list: a string becomes a list of
  one, a list keeps its strings, anything else (which `HouseSettings`
  refuses before it gets here) gives `[]`.
  - `prefix`: the `suppressionPrefix` setting.
- `prefixOf(name, prefix)`: the longest of the prefixes `name` starts
  with, or `null` when it starts with none. Messages name the namespace
  with it.
  - `name`: a rule name from a directive.
  - `prefix`: the `suppressionPrefix` setting.
- `covered(name, prefix)`: `name` starts with one of the prefixes, whether
  or not it is suppressible.
  - `name`: a rule name from a directive.
  - `prefix`: the `suppressionPrefix` setting.
- `locked(name, prefix, suppressible)`: `name` starts with one of the
  prefixes and is not in `suppressible`; such rules are never
  suppressible.
  - `name`: a rule name from a directive.
  - `prefix`: the `suppressionPrefix` setting, a string or a list.
  - `suppressible`: full rule names exempt from the lock; default `[]`.
- `allows(body, markdown, prefix, suppressible)`: the body is a directive,
  none of its names is locked, and each name equals an entry exactly. A
  suppressible rule still needs its entry.
  - `body`: a comment without its delimiters.
  - `markdown`: the sibling doc's text, or `null`.
  - `prefix`: the `suppressionPrefix` setting (`house/` by default), a
    string or a list.
  - `suppressible`: full rule names exempt from the lock, from any of the
    prefixes; default `[]`.
- `readDoc(docPath)`: the file's text, or `null` when it cannot be read.
  - `docPath`: the absolute path of the sibling doc.

## Security

Locked rules stay unsuppressible whatever the doc lists, and only list items
count, because free-text matching accepted prose such as "we never disable
`no-console`" as a licence to disable it. The one rule open by default,
`house/no-raw-html`, is open because a static, data-free sink has no other
honest spelling; its directive is still refused until the doc lists it with
a reason, and `suppressible: []` closes it again.

## Tests

`suppressions.test.mjs`: section bounds, directive forms, every disable
form with and without names, entry parsing,
the lock, a suppressible rule under the locked prefix, a list of two
prefixes (both namespaces locked, a third left open, a suppressible rule of
the second honoured only when listed and refused when not suppressible),
the empty list and the empty prefix, exact matching and `readDoc`.
