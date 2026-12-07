# docs-check.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). The whole check of one
repository: walks it (`DocsTree`), then reads each doc beside its source and runs the export
match (`DocsExports`) and the format rules (`DocsFormat`). Every problem becomes one finding,
`{ rule, doc, name, message }`, printed as `<rule> <doc> <name>: <message>` and counted per doc
and rule by `DocsBaseline`. Replaces the check half of the oi-frontend-toolkit `docs-site.mjs`.

## `DocsCheck`

Runs every rule and returns the findings in a stable order: `nodoc`, `orphan` and `dup` for the
tree, then per doc (in path order) `parse`, or `stale`, `undoc` and the format rules. Throws
only when a file cannot be read; a source that does not parse is a `parse` finding.

```ts
class DocsCheck {
  static TREE_RULES: string[]
  static DOC_RULES: string[]
  static RULES: string[]
  static BARREL_RULES: string[]
  static run(root: string, config: DocsOptions, parser?: Parser): Finding[]
  static tree(tree: Tree, config: DocsOptions): Finding[]
  static doc({
    doc,
    source,
    markdown,
    code,
    parser,
    languages,
    barrels,
    barrelRules,
  }: DocInput): Finding[]
}
```

The rules (`RULES`, in this order):

| Rule                 | Doc in the finding              | Fails when                                                                                      |
| -------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `nodoc`              | the doc that should exist       | a source under `requireDocs` has no sibling `<base>.md`                                         |
| `orphan`             | the doc                         | a doc has no source of the same base name (guides and `standalone` names excepted)              |
| `dup`                | the doc the sources would share | two sources in one folder share a base name (`a.ts` and `a.tsx`)                                |
| `parse`              | the source's doc                | the source does not parse with the typescript-eslint parser                                     |
| `stale`              | the doc                         | a ``## `Name` `` heading names nothing the source exports (a module with `export *` is skipped) |
| `undoc`              | the doc                         | an export has no section and is not in `## Constants`, or a public method is never named        |
| `constants`          | the doc                         | see `DocsFormat`                                                                                |
| `description`        | the doc                         | see `DocsFormat`                                                                                |
| `codeblock`          | the doc                         | see `DocsFormat`                                                                                |
| `codeblock-unparsed` | the doc                         | see `DocsFormat`                                                                                |
| `signature`          | the doc                         | see `DocsFormat`                                                                                |
| `params`             | the doc                         | see `DocsFormat`                                                                                |

Barrels (`docs.barrels`) get only the rules in `docs.barrelRules`, `stale` by default: they
list the modules they re-export, not every symbol. A project whose barrel docs name each
re-export adds `undoc`. A barrel's `parse` failure is always reported.

Whether a rule may be baselined is the CLI's business (`docs.baselineRules`); every finding is
returned here.

- `TREE_RULES`: `nodoc`, `orphan` and `dup`, the rules about the file tree.
- `DOC_RULES`: `stale`, `undoc` and the format rules, the rules about one parsed doc.
- `RULES`: every rule name, in report order.
- `BARREL_RULES`: the default `barrelRules`, `["stale"]`.
- `run(root, config, parser)`: every finding of the repository.
  - `root`: the absolute root; finding paths are relative to it.
  - `config`: the normalised `DocsConfig` options.
  - `parser`: default `DocsExports.parser()`.
- `tree(tree, config)`: the `nodoc`, `orphan` and `dup` findings; the name is the source's file
  name (for `dup`, the names joined by commas) or the doc's.
  - `tree`: from `DocsTree.collect`.
  - `config`: the options, for the stems.
- `doc({ doc, source, markdown, code, parser, languages, barrels, barrelRules })`: the findings
  of one doc.
  - `doc`: the doc's relative path, printed in each finding.
  - `source`: the source's relative path; picks JSX parsing and barrels.
  - `markdown`: the doc's text.
  - `code`: the source's text.
  - `parser`: the typescript-eslint parser.
  - `languages`: the accepted code-block languages, a `Set`.
  - `barrels`: the barrel base names.
  - `barrelRules`: the rules kept for a barrel; default `BARREL_RULES`.
  - Returns a single `parse` finding when the source does not parse.

## Tests

`docs-check.test.mjs`: a temp repository with a stale heading, an uncovered const, a component
without a description, a source that does not parse, a barrel with a named re-export, an
undocumented source, an orphan, a duplicate pair and a guide, reported in order; the same tree
with no barrels and no required docs; `barrelRules` adding `undoc` to barrels; the rule lists;
`tree` on a hand-made tree; `doc` with a Constants block in an accepted and a refused language.
