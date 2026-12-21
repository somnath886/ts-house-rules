---
name: docs-convention
description: Write, rewrite or audit a source file's sibling .md doc. Where the project has its own docs checker or docs rule, writes in the project's format; otherwise in the house docs format (H1 and Layer line, one Constants block for exported consts, per export a description, a declaration code block, Parameters, Returns and Throws; Props for components). Use when the user asks to document a file, fix or audit docs, fix docs check findings, or after creating or changing a source file whose doc must follow. Argument is a source path, a directory, or nothing (the files changed on the branch). If the project has its own skill for the same task, use that one instead.
argument-hint: "[source-path | directory]"
---

# Docs convention

Every source file has a sibling `<name>.md` (core rules §5). This skill sets
what goes in it. The project's `.agents/rules/house-core.md` wins if they
disagree; without one, read `../../rules/house-core.md` from this skill's folder.
Where the project runs `house-docs check`, it enforces the mechanical parts
of the format its config names (see Checks).

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `docs-convention <path>` writes or rewrites the doc of one source;
`docs-convention <dir>` does every source under it; with no argument, audit
the sources changed against the main branch and fix their docs.

## Which format

Decide this before writing a line. Read `package.json` scripts and the
project's rules:

- **The project has its own docs checker** (a `docs:check` script, or any
  gate script, that checks docs and does not run `house-docs check`) **or
  its own docs rule: the project's format wins**, for every part of a doc,
  exported consts included (a project may want a heading per const where
  the house format wants one `## Constants` block; no doc passes both).
  Learn the format from the checker (its source, config and README), the
  project's rules, and two or three docs that pass it. Write and audit in
  that format, and run the project's checker through its script. Do not
  run `house-docs check` on those docs, do not report a difference from
  the house format as a problem, and do not convert a doc from one format
  to the other unless the user asks for that migration.
- **The project runs `house-docs check` with `docs.format: "headings"`**
  (in `house.config.mjs` or `package.json#house`): one ``## `Name` ``
  heading per export, consts and types included, and every public method
  named in a backtick span. No `## Constants` block, and no fixed layout
  under a heading; follow the project's rules and its existing docs for
  the rest. The check does not run the format rules below in that profile.
- **The project runs `house-docs check` with the default format, or has no
  docs convention yet:** the house format below.

## The house format, top to bottom

1. `# <file name>` (H1, with extension), then a `Layer:` paragraph: where
   the file sits (server, client, shared; the package), "framework-free"
   where true, and what it is for in one or two sentences. Ported code names
   its source here.
2. `## Constants`, when the file exports a `const` that is not a class,
   function or component: one bullet per const saying what it is, then
   **one** code block listing every exported const with its type or literal
   value. No heading per const.
3. One ``## `Name` `` section per other export (class, function,
   component, interface, type, zod schema), in source order, each with:
   1. **Description**: what it is for, when to use it, what it guarantees.
      Do not restate the code block.
   2. **Code block** (`ts` or `tsx`): the declaration only, never bodies. A
      class lists its public fields and every public method signature; a
      function its full signature with overloads; a type its full shape; a
      zod schema its inferred type written out, not the zod chain.
   3. **Parameters** (`### Parameters`; for a class, bullets under each
      method): ``- `name`: meaning; default; edge cases``. A parameter whose
      type is a complex type from another file is named in backticks, not
      copied.
   4. **Returns** (`### Returns`): what comes back, including `null`,
      `undefined` or empty values and when. Skip for `void`.
   5. **Throws** (`### Throws`): the fixed errors, or "Never throws."
      Required for parsers, clients and validators.
   6. **Fields** (types): only fields whose meaning the name and type do not
      make obvious.
   7. **Example** (optional): a short block with invented data only
      (security rules §7).
4. Components use `### Props` instead of Parameters: one bullet per prop,
   callbacks with their arguments; then keyboard and focus behaviour and
   what renders when the data is empty.
5. `## Security` when the file touches user data, URLs, tokens, HTML or
   upstream responses; `## Suppressions` with one item per allowed directive
   (``- `rule-name` — reason``); `## Tests`: what the colocated test covers.

Barrels (`index.ts`) list the modules they re-export instead of every
symbol.

## Templates

### Class

````md
## `PriceFormat`

Formats amounts in minor units for display. Pure; never touches the locale
of the machine it runs on.

```ts
class PriceFormat {
  static readonly DEFAULT_CURRENCY: string
  static format(amount: number, currency?: string): string
  static parse(text: string): number | null
}
```

- `format(amount, currency)`: the amount as `"$12.50"`.
  - `amount`: minor units (cents); negative amounts keep their sign.
  - `currency`: ISO 4217 code; default `DEFAULT_CURRENCY`.
  - Never throws.
- `parse(text)`: the inverse of `format`.
  - `text`: a formatted amount.
  - Returns `null` when the text is not an amount.
````

### Function and constants

````md
## Constants

- `MAX_ROWS`: rows read before a file is refused.

```ts
const MAX_ROWS: 200000
```

## `readRows`

Reads JSON or NDJSON text into rows without throwing.

```ts
function readRows(text: string, limits?: RowLimits): RowRead
```

### Parameters

- `text`: the whole file as text.
- `limits`: `RowLimits`; default `RowLimits.DEFAULT`.

### Returns

`RowRead`: `{ ok: true, rows }`, or `{ ok: false, code }` when the text is
not JSON or has more than `MAX_ROWS` rows.

### Throws

Never throws.
````

## Write or rewrite

1. Read the source and its existing doc. Keep every true fact and recorded
   decision from the old doc; move prose into the right section rather than
   deleting it.
2. List the exports (values, types, classes and their public methods).
   Write the doc in the order above.
3. Copy signatures from the source exactly (names, optional marks, types).
4. Run the project's docs check through its script (`pnpm docs:check` or
   the manager's equivalent; `house-docs check` only where that script runs
   it) and the project's own Prettier on the doc
   (`pnpm exec prettier --write <doc>` or
   `npm exec --no -- prettier --write <doc>`; never a bare `npx`, which
   downloads a missing tool).

## Audit

Report one row per problem, `file | export | problem`. In a project with
its own docs format, the problems are the ones its checker and rules
define. In the house format, the problem is one of: no doc, orphan doc, no
description, no code block, signature differs from source, parameter
missing, parameter described but gone, no Returns, no Throws
(parser/client/validator), const outside `## Constants`, fields
copied from another file's type. Then fix them, unless the user asked for
the report only.

## Checks

These hold where the project has adopted `house-docs check` (it is in a
`package.json` script); elsewhere the project's own checker is the check.

`house-docs check` fails on a missing doc, an orphan doc, a stale or missing
export heading, and the format problems above, printing one line per
problem (in the `headings` format: a missing doc, a stale or missing export
heading and an unnamed public method only, plus an orphan doc in the folders
`docs.orphanDirs` lists). Docs that do not meet the format yet are counted in its baseline,
which only shrinks: never add to it, fix the doc. After fixing a baselined
doc, update the baseline with the check's update flag (see its README);
growing it needs the user's explicit sign-off.
