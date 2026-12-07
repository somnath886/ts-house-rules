# no-comments.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/no-comments`
rule: no comments in the code roots (sources and tests); rationale belongs in
the sibling `.md`. The only exceptions are an `eslint-disable-next-line
<rule>` or `@ts-expect-error` listed as its own item under
`## Suppressions` in that `.md`. Rules under `suppressionPrefix` (`house/`)
can never be suppressed. A shebang counts as a comment.

## Constants

- `noComments`: the ESLint rule; messages `comment`, `suppression` (a
  directive the doc does not list) and `locked`.

```ts
const noComments: import("eslint").Rule.RuleModule
```

## `HouseCommentCheck`

Judges one comment against the sibling doc's `## Suppressions` list; the
rule and the repo check share it.

```ts
class HouseCommentCheck {
  static problem(
    body: string,
    markdown: string | null,
    prefix: string,
  ): { messageId: string; names: string[] } | null
  static body(comment: { type: string; value: string }): string
}
```

- `problem(body, markdown, prefix)`: `null` for an allowed directive, else
  the message id and the directive's names (only the locked ones for
  `locked`).
  - `body`: the comment text without delimiters.
  - `markdown`: the sibling doc, or `null`.
  - `prefix`: the locked rule prefix.
- `body(comment)`: the comment's value, with `#!` restored for a shebang.
  - `comment`: an ESLint comment token.

Neither method throws.

## Security

A file-level `/* eslint-disable */` silences this rule inside ESLint; the
repo check, which ignores directives, still reports the comment.

## Tests

`no-comments.test.mjs`: every comment kind (line, block, JSDoc, JSX,
shebang), listed, unlisted, partial and prose suppressions, locked rules, a
custom prefix, files outside the roots and in private or skipped folders.
