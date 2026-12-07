# @ts-house-rules/docs-check

`house-docs-check` keeps a TypeScript or JavaScript codebase documented file by file. Every
source has a sibling Markdown doc (`plan-compact.ts` → `plan-compact.md`). The check keeps that
doc in step with the source's exports and in one fixed format. Existing gaps go into a baseline
that can only shrink.

It works on any layout: a Next app, a Vite + React app, shadcn and Tailwind components, or a
library workspace. Point it at the folders you want covered.

## The doc format

````md
# plan-compact.ts

Layer: `src/rows` (framework-free). What the file is for, in a sentence or two.

## Constants

- `MAX_ROWS`: rows read before the file is refused.

```ts
const MAX_ROWS: 200000
```

## `PlanCompact`

Makes a plan list only the columns its page uses.

```ts
class PlanCompact {
  static of(plan: Plan): Plan
  static keeps(column: ColumnPlan, used: ReadonlySet<string>): boolean
}
```

- `of(plan)`: every set compacted.
  - `plan`: a full or compact `Plan`.
- `keeps(column, used)`: whether a column stays.
  - `column`: the column to test.
  - `used`: the keys the page uses.

## Tests

What the colocated test covers.
````

Every doc follows the same layout:

- an H1 with the file name, then a `Layer:` paragraph;
- one `## Constants` section with one code block that declares every exported const;
- then one ``## `Name` `` section per other export: a description, a declaration code block
  (no bodies), and the parameters, each named in its own backtick span. React components list
  their props the same way.

Barrels (`index.*`) list the modules they re-export instead.

## What it checks

Each problem prints as one line: `<rule> <doc> <name>: <what>`.

| Rule                 | Fails when                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `nodoc`              | a source has no sibling doc (`<doc>` is the doc that should exist)                                                              |
| `orphan`             | a doc has no source with its base name (guides, `README.md` and the like excepted)                                              |
| `dup`                | two sources in one folder share a base name (`a.ts` and `a.tsx`)                                                                |
| `parse`              | the source does not parse                                                                                                       |
| `stale`              | a ``## `Name` `` heading names something the source no longer exports                                                           |
| `undoc`              | an export has no section (and is not in `## Constants`), or a class's public method is never named                              |
| `constants`          | an exported const has its own heading or is missing from the one `## Constants` code block, or that section is malformed        |
| `description`        | an export section has no prose before its code block                                                                            |
| `codeblock`          | an export section has no code block in an accepted language                                                                     |
| `codeblock-unparsed` | the declaration block does not parse (no `...` placeholders)                                                                    |
| `signature`          | the block's names differ from the source: class members, parameter names, order and `?` marks, props, type properties, zod keys |
| `params`             | a parameter, destructured key or prop is not named in its own backtick span after the block                                     |

The check compares names, never types, so a block may simplify a type. Sources are parsed
with the typescript-eslint parser, so "export" means the same thing here as in the house lint
rules.

## Usage

```sh
house-docs-check                                 # exit 1 on anything new, worse, or fixed but still baselined
house-docs-check --all                           # also print the baselined findings
house-docs-check --update-baseline               # shrink the baseline after fixing docs
house-docs-check --update-baseline --allow-grow  # accept new findings (needs sign-off)
house-docs-check --root packages/web             # check another folder, with its own config
```

Exit codes: `0` clean, `1` problems or an error (bad config, bad baseline), `2` bad arguments.

## Config

The check reads the `docs` key of the house config. It looks in `house.config.mjs` (or
`house.config.js`) at the root first, then in the `house` key of `package.json`. Other keys in
that file belong to other house tools and are ignored here. Every key is optional. A list you
give replaces the default list; it is never merged with it.

```js
export default {
  docs: {
    roots: ["src", "scripts"],
    requireDocs: ["src"],
    privateDirs: ["src/generated"],
    ignore: ["*.config.*", "*.stories.tsx"],
    baseline: "house-docs-baseline.json",
  },
}
```

| Key           | Default                                                                                                 | Meaning                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `roots`       | `["."]`                                                                                                 | folders walked for sources and docs                                                          |
| `requireDocs` | same as `roots`                                                                                         | folders whose sources must have a doc; docs elsewhere in the roots are still checked         |
| `guides`      | `["docs"]`                                                                                              | free-form Markdown folders: never orphans, their code is not a source                        |
| `skipDirs`    | `node_modules`, `dist`, `build`, `coverage`, `out`, `public`, `vendor`, `__snapshots__`, `__fixtures__` | folder names skipped anywhere (folders starting with `.` always are)                         |
| `privateDirs` | `[]`                                                                                                    | paths skipped entirely                                                                       |
| `ignore`      | `["*.config.*"]`                                                                                        | file globs (`*`, `?`, `**`); without a `/` they match the base name, with one the whole path |
| `barrels`     | `["index"]`                                                                                             | barrel base names: only `stale` applies                                                      |
| `extensions`  | `.ts .tsx .mts .cts .js .jsx .mjs .cjs`                                                                 | source extensions (`.d.ts` never counts)                                                     |
| `testInfixes` | `[".test", ".spec"]`                                                                                    | `x.test.ts` is a test, not a source; it shares `x.md`                                        |
| `standalone`  | `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE.md`                                            | docs that are never orphans                                                                  |
| `languages`   | `ts tsx mts cts typescript js jsx mjs cjs javascript`                                                   | code-block languages that hold a declaration                                                 |
| `baseline`    | `"house-docs-baseline.json"`                                                                            | the baseline file, relative to the root                                                      |

A typo in a key, or a value of the wrong type, stops the check with an error that names the
file and the key.

## Baseline workflow

`house-docs-baseline.json` maps each doc to the number of findings of each rule it is allowed
today:

```json
{
  "src/rows/plan-compact.md": {
    "params": 2,
    "signature": 1
  }
}
```

1. **Adopt.** Run `house-docs-check --update-baseline --allow-grow` once and commit the file.
   The check now passes, and every existing gap is listed by doc and rule.
2. **No new debt.** A new doc with a finding fails (it isn't in the baseline). So does a
   baselined doc whose count goes up (`worse <doc>: <rule> 3, baseline allows 2`).
3. **Ratchet down.** When you fix a doc, the check fails with
   `fixed <doc>: <rule> 0, baseline still allows 1`. Run `house-docs-check --update-baseline`
   and commit the smaller file. That way the allowance can't silently cover a later
   regression.
4. **Growing it is a decision.** `--update-baseline` refuses to raise any count unless you add
   `--allow-grow`. Treat that flag as needing a reviewer's sign-off.

`--all` prints every finding, baselined ones included, when you want the full list to work
through.

## CI

Run it next to your lint and tests:

```json
{
  "scripts": {
    "docs:check": "house-docs-check"
  }
}
```

```yaml
- run: pnpm docs:check
```

The baseline lives in the repository, so a pull request that fixes docs must also shrink the
baseline, and one that adds debt fails until it is fixed or signed off. In a workspace, give
each package its own run if packages keep their own config:
`house-docs-check --root packages/web`.

## Requirements

- Node 20.10 or later.
- Peer dependencies: `typescript-eslint` 8 (its parser reads sources and code blocks) and
  `typescript` 5.

## Programmatic use

`import { DocsCheck, DocsConfig } from "@ts-house-rules/docs-check"`. Then
`DocsCheck.run(root, await DocsConfig.load(root))` returns the findings, each
`{ rule, doc, name, message }`. Each module's own doc sits beside it in `src/`.
