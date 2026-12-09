# index.mjs

Layer: `@ts-house-rules/docs` `src/site` (barrel, the package's `./site` export). Re-exports
the site generator for programmatic use. Importing it loads the site's renderers (`react`,
`react-dom`, `react-markdown`, `remark-gfm`, `shiki`, regular dependencies of the package);
the `.` export does not.

- `site-build.mjs`: `SiteBuild`, the build.
- `site-cli.mjs`: `SiteCli`, the `house-docs build` command.
- `site-client.mjs`: `SiteClient`, the browser script.
- `site-config.mjs`: `SiteConfig`, the `docs.site` options.
- `site-html.mjs`: `SiteHtml`, the page templates.
- `site-links.mjs`: `SiteLinks`, links from backticked paths and names.
- `site-markdown.mjs`: `SiteMarkdown`, Markdown to HTML.
- `site-style.mjs`: `SiteStyle`, the stylesheet.
- `site-tree.mjs`: `SiteTree`, pages, folders and packages.

## Tests

`index.test.mjs`: the barrel exposes exactly those classes.
