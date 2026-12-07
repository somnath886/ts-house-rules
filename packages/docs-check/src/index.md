# index.mjs

Layer: `@ts-house-rules/docs-check` `src/` (barrel, the package's `.` export). Re-exports every
module of the package for programmatic use; the CLI is `cli.mjs`.

- `cli.mjs`: `DocsCli`, the `house-docs-check` command.
- `docs-baseline.mjs`: `DocsBaseline`, the per-doc, per-rule ratchet.
- `docs-check.mjs`: `DocsCheck`, every rule over a repository.
- `docs-config.mjs`: `DocsConfig`, the `docs` options of the house config.
- `docs-exports.mjs`: `DocsExports`, headings against exports.
- `docs-format.mjs`: `DocsFormat`, the format rules of one doc.
- `docs-scope.mjs`: `DocsScope`, path classification.
- `docs-sections.mjs`: `DocsSections`, the Markdown reader.
- `docs-shapes.mjs`: `DocsShapes`, export shapes and code-block declarations.
- `docs-tree.mjs`: `DocsTree`, the walk and the source-doc pairing.
- `module-exports.mjs`: `ModuleExports`, what a module exports.

## Tests

`index.test.mjs`: the barrel exposes exactly those classes.
