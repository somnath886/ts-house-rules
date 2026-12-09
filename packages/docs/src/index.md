# index.mjs

Layer: `@ts-house-rules/docs` `src/` (barrel, the package's `.` export). Re-exports every
module of the check for programmatic use; the bin is `house-docs.mjs`.

- `cli.mjs`: `DocsCli`, the `house-docs check` subcommand.
- `docs-baseline.mjs`: `DocsBaseline`, the per-doc, per-rule ratchet.
- `docs-config.mjs`: `DocsConfig`, the `docs` options of the house config.
- `docs-exports.mjs`: `DocsExports`, headings against exports.
- `docs-findings.mjs`: `DocsFindings`, every rule over a repository.
- `docs-format.mjs`: `DocsFormat`, the format rules of one doc.
- `docs-profile.mjs`: `DocsProfile`, the doc format a repo checks against.
- `docs-routes.mjs`: `DocsRoutes`, route files and their titles.
- `docs-scope.mjs`: `DocsScope`, path classification.
- `docs-sections.mjs`: `DocsSections`, the Markdown reader.
- `docs-shapes.mjs`: `DocsShapes`, export shapes and code-block declarations.
- `docs-tree.mjs`: `DocsTree`, the walk and the source-doc pairing.
- `house-docs.mjs`: `HouseDocs`, the `house-docs` command (`check`, `build`).
- `module-exports.mjs`: `ModuleExports`, what a module exports.
- `next-page-extensions.mjs`: `NextPageExtensions`, the Next `pageExtensions` guard.

The site generator is not re-exported here, so importing the check never loads React, the
Markdown renderer or the highlighter; it lives behind the `./site` export (`site/index.mjs`).

## Tests

`index.test.mjs`: the barrel exposes exactly those classes.
