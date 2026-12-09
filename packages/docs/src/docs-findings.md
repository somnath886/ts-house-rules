# docs-findings.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). The whole check of one
repository: walks it (`DocsTree`), then reads each doc beside its source and runs the export
match (`DocsExports`) and the format rules (`DocsFormat`). Every problem becomes one finding,
`{ rule, doc, name, message }`, printed as `<rule> <doc> <name>: <message>` and counted per doc
and rule by `DocsBaseline`. It is the one finding engine: `house-docs check` prints its findings
and `house-docs build` (`site/site-build.mjs`) renders the same list on the report page.

## `DocsFindings`

Runs every rule and returns the findings in a stable order: `nodoc`, `orphan` and `dup` for the
tree, then per doc (in path order) `parse`, or `stale`, `undoc` and the format rules. Throws
only when a file cannot be read; a source that does not parse is a `parse` finding.

```ts
class DocsFindings {
  static TREE_RULES: string[]
  static DOC_RULES: string[]
  static RULES: string[]
  static BARREL_RULES: string[]
  static run(root: string, config: DocsOptions, parser?: Parser, tree?: Tree): Finding[]
  static tree(tree: Tree, config: DocsOptions): Finding[]
  static orphans(tree: Tree, config: DocsOptions, rules?: Set<string>): string[]
  static doc({
    doc,
    source,
    markdown,
    code,
    parser,
    languages,
    barrels,
    barrelRules,
    format,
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
- `run(root, config, parser, tree)`: every finding of the repository.
  - `root`: the absolute root; finding paths are relative to it.
  - `config`: the normalised `DocsConfig` options.
  - `parser`: default `DocsExports.parser()`.
  - `tree`: the walk to judge; default `DocsTree.collect(root, config)`. The site passes the
    walk it also draws its pages from, so both see the same files.
- `tree(tree, config)`: the tree findings of the format's `DocsProfile.treeRules`: `nodoc`,
  `orphan` and `dup` in `house`; only `nodoc` in `headings`, where a source that shares its
  base name with the source the doc pairs with (`tree.shadowed`) is a `nodoc` too, and
  `orphan` runs inside `docs.orphanDirs` (see `orphans`). The name is the source's file name
  (for `dup`, the names joined by commas) or the doc's.
  - `tree`: from `DocsTree.collect`.
  - `config`: the options, for the stems, `format` and `orphanDirs`.
- `orphans(tree, config, rules)`: the docs reported as `orphan`: every `tree.orphans` entry
  when the format's tree rules include `orphan` (`house`, where `orphanDirs` changes nothing);
  otherwise (`headings`) only those inside one of `config.orphanDirs`, at any depth (`""`, from
  `"."`, is the whole root). The default `orphanDirs: []` reports none, as before.
  `tree.orphans` already leaves out guides and `standalone` names (`README.md` and the like),
  and pairs a doc only with a source: `Foo.md` beside nothing but `Foo.test.ts` is an orphan,
  in both formats. A missing `orphanDirs` (a hand-built config) counts as `[]`.
  - `tree`: from `DocsTree.collect`.
  - `config`: the options, for `format` and `orphanDirs`.
  - `rules`: the format's tree rules; default `DocsProfile.treeRules(config.format)`.
- `doc({ doc, source, markdown, code, parser, languages, barrels, barrelRules, format })`: the findings
  of one doc.
  - `doc`: the doc's relative path, printed in each finding.
  - `source`: the source's relative path; picks JSX parsing and barrels.
  - `markdown`: the doc's text.
  - `code`: the source's text.
  - `parser`: the typescript-eslint parser.
  - `languages`: the accepted code-block languages, a `Set`.
  - `barrels`: the barrel base names.
  - `barrelRules`: the rules kept for a barrel; default `BARREL_RULES`.
  - `format`: the doc format (`DocsProfile`); default `house`. In `headings` the `## Constants`
    block covers nothing and the format rules do not run.
  - Returns a single `parse` finding when the source does not parse.

`run` also adds the `guard` findings of `NextPageExtensions` when `docs.next.pageExtensions` is
set: a route-named doc Next would serve, or a guard that cannot run (no `next.config.*`, or a
`pageExtensions` it cannot read). `guard` is not in `RULES`, so it can never be baselined.

## Tests

`docs-findings.test.mjs`: a temp repository with a stale heading, an uncovered const, a component
without a description, a source that does not parse, a barrel with a named re-export, an
undocumented source, an orphan, a duplicate pair and a guide, reported in order; the same tree
with no barrels and no required docs; `barrelRules` adding `undoc` to barrels; the rule lists;
`tree` on a hand-made tree; `orphans` in the `headings` format inside, below and outside the
orphan dirs, with the default, with the whole root, and unchanged in `house`; `doc` with a Constants block in an accepted and a refused language. The `headings` tree rules
are covered in `docs-profile.test.mjs`, the guard in `next-page-extensions.test.mjs`, and the
site sharing these findings in `site/site-build.test.mjs`.
