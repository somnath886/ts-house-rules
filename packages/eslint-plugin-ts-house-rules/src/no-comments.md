# no-comments.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/no-comments`
rule: no comments in the comment roots (sources and tests); rationale belongs
in the sibling `.md`. The comment roots are `commentRoots`, which default to
`roots`; a project that names files everywhere but bans comments only in
part of the tree sets them apart. The only exceptions are an
`eslint-disable-next-line <rule>` or `@ts-expect-error` listed as its own
item under `## Suppressions` in that `.md`. Rules under `suppressionPrefix`
(`house/` by default; a string or a list of prefixes, such as
`["house/", "extra/"]` for a project that locks its own namespace too) can
never be suppressed, except the ones named in `suppressible`
(`house/no-raw-html` by default), which still need their entry. A shebang
counts as a comment.

That lock does not follow `commentRoots`. In a root that is not a comment
root, plain comments and suppressions of other rules are left alone, but a
directive that would silence a rule under the prefixes is still reported:
one that names a locked rule, one that names no rule at all (`eslint-disable` and
`eslint-disable-next-line` on their own silence every rule), and one that
names a suppressible rule without its entry in the sibling `.md` or in a
form other than `eslint-disable-next-line`. With an empty prefix list
nothing is locked, so a directive with no rule name is left alone there
too. Outside the roots and the comment roots the rule does nothing.

## Constants

- `noComments`: the ESLint rule; messages `comment`, `suppression` (a
  directive the doc does not list), `locked`, and, in a root outside the
  comment roots, `bare` (a directive that names no rule) and `form` (a
  suppressible locked-namespace rule disabled by anything but
  `eslint-disable-next-line`). The `locked` and `bare` messages name the
  namespaces in their `namespaces` data (`house/*`, or
  `house/*, extra/*`).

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
    prefix: string | string[],
    suppressible?: string[],
  ): { messageId: string; names: string[] } | null
  static lockProblem(
    body: string,
    markdown: string | null,
    prefix: string | string[],
    suppressible?: string[],
  ): { messageId: string; names: string[] } | null
  static namespaces(
    problem: { messageId: string; names: string[] },
    prefix: string | string[],
  ): string
  static body(comment: { type: string; value: string }): string
}
```

- `problem(body, markdown, prefix, suppressible)`: `null` for an allowed
  directive, else the message id and the directive's names (only the locked
  ones for `locked`).
  - `body`: the comment text without delimiters.
  - `markdown`: the sibling doc, or `null`.
  - `prefix`: the locked rule prefix, or a list of them.
  - `suppressible`: full rule names exempt from the lock; default `[]`.
- `lockProblem(body, markdown, prefix, suppressible)`: the judgement for
  a comment in a root that is not a comment root: `null` for a plain
  comment, `@ts-expect-error` and a directive that names only rules outside
  the prefixes; `bare` for a disable directive with no rule name (`null`
  when the prefix list is empty); `locked`
  with the locked names; `form` for a suppressible rule in a directive
  that is not `eslint-disable-next-line`; `suppression` for one the doc
  does not list.
  - `body`: the comment text without delimiters.
  - `markdown`: the sibling doc, or `null`.
  - `prefix`: the locked rule prefix, or a list of them.
  - `suppressible`: full rule names exempt from the lock; default `[]`.
- `namespaces(problem, prefix)`: the text the `locked` and `bare` messages
  show: for `locked`, each prefix a locked name falls under (its longest
  match), and otherwise every prefix, each followed by `*` and joined by
  `, ` (`house/*`, `house/*, extra/*`, `*` for the empty prefix; `""` for
  an empty list).
  - `problem`: a `problem` or `lockProblem` result.
  - `prefix`: the locked rule prefix, or a list of them.
- `body(comment)`: the comment's value, with `#!` restored for a shebang.
  - `comment`: an ESLint comment token.

None of the methods throws.

## Security

A file-level `/* eslint-disable */` silences this rule inside ESLint; the
repo check, which ignores directives, still reports the comment, in the
comment roots and in every other root. Without the lock across the roots,
narrowing `commentRoots` would have made every `house/*` rule suppressible
by a bare directive in the rest of the tree.

## Tests

`no-comments.test.mjs`: every comment kind (line, block, JSDoc, JSX,
shebang), listed, unlisted, partial and prose suppressions, locked rules, a
custom prefix, a list of two prefixes with a second plugin's rules (both
namespaces locked, a third left open, a suppressible rule of the second
honoured only when listed and refused once it is not suppressible, the
message naming each namespace, and ESLint honouring the directive while
the lock still reports it), the empty list and the empty prefix, files outside the roots and in private or skipped folders,
comment roots narrower than the roots and outside them, a `coverage` folder
once `skipDirs` is replaced, a listed, an unlisted and a re-locked
`house/no-raw-html` directive, and, in a root outside the comment roots,
plain comments and other rules' directives allowed and locked, bare,
unlisted and wrong-form house directives reported.
