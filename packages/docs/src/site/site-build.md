# site-build.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only). Builds the static docs site
(`house-docs build`) from the same walk and the same findings as `house-docs check`, for an app
(one tree) or a monorepo (a section per package).

## `SiteBuild`

Builds the whole site in memory, then replaces the output folder. The layout comes from
`docs.site.packages`: empty, one tree of `docs.roots` and `docs.guides`; else one section per
package.

```ts
class SiteBuild {
  static MARKER: ".docs-site"
  static MARKER_TEXT: string
  static outDir(root: string, out?: string): string
  static write(out: string, rel: string, content: string): void
  static read(root: string, pages: Page[]): { entry: Page; markdown: string }[]
  static collect(
    root: string,
    config: DocsOptions,
    site: SiteOptions,
  ): {
    tree: Tree
    findings: Finding[]
    packages: Package[]
    scope: string[] | null
    pages: Page[]
  }
  static sourceHref(root: string, source: string, sourceBase: string | null): string
  static cards(packages: Package[], sources: string[], undocumented: string[]): Card[]
  static staleByPage(findings: Finding[], pages: Page[]): Map<string, string[]>
  static build({
    root,
    config,
    out,
    sourceBase,
    now,
  }: BuildOptions): Promise<{ out: string; totals: Totals; findings: Finding[] }>
}
```

- `MARKER`: `DocsTree.SITE_MARKER`, written into every output folder. The walk skips a folder
  holding it, so neither the check nor a later build ever reads the site.
- `MARKER_TEXT`: what the marker file says.
- `outDir(root, out)`: the absolute output folder. Throws unless it is strictly inside `root`
  and, when it already has files, holds `MARKER`, so a typo like `--out lib` can never wipe
  source.
  - `root`: the repo root.
  - `out`: the folder, relative to `root`; default `SiteConfig.OUT`.
- `write(out, rel, content)`: writes one file, creating its folders.
  - `out`: the output folder.
  - `rel`: the file's path inside it.
  - `content`: the text to write.
- `read(root, pages)`: each page with its Markdown.
  - `root`: the repo root.
  - `pages`: from `SiteTree.pages`.
- `collect(root, config, site)`: one `DocsTree.collect` walk, the findings `DocsFindings.run`
  makes of that same walk, the packages (`SiteTree.packages`, which throws on a
  `docs.site.packages` entry that finds no package or lies outside `docs.roots`), the page
  scope (the package folders, or `null` for one tree) and the pages in it.
  - `root`: the repo root.
  - `config`: the normalised `docs` options.
  - `site`: `config.site` with its name resolved.
- `sourceHref(root, source, sourceBase)`: the link to a source file.
  - `root`: the repo root, for the local link.
  - `source`: the source's path.
  - `sourceBase`: when given (a hosted copy, such as a repository's blob URL), the link is
    `sourceBase` + path; else a `vscode://file/` link to the local file.
- `cards(packages, sources, undocumented)`: each package with its `sources` and `documented`
  counts (`SiteTree.coverage`, whose areas are the package folders).
  - `packages`: from `collect`.
  - `sources`: the sources in the page scope.
  - `undocumented`: the sources of the `nodoc` findings.
- `staleByPage(findings, pages)`: the `stale` names of each page, for its warning.
  - `findings`: from `DocsFindings.run`.
  - `pages`: the pages.
- `build({ root, config, out, sourceBase, now })`: `collect`s, indexes symbols from the docs'
  headings, renders each doc (`SiteMarkdown.render`) and writes:
  - `index.html`: one card per package (`SiteHtml.packagesHome`) or the tree's home
    (`SiteHtml.treeHome`);
  - each doc page, and one `index.html` per folder (inside a package only, by package; a
    package page `SiteHtml.packagePage` each);
  - `report.html`: the coverage of the sources in the page scope (the home page's counts) and
    every finding of the check, over all of `docs.roots` and unfiltered by the baseline
    (`SiteHtml.report`);
  - `assets/`: `docs.css`, `docs.js`, `search.js`, and `nav.js` (one tree) or `packages.js`
    and one `nav-<key>.js` per package.

  Everything is rendered in memory first; the old output is removed only after rendering
  succeeds. Returns the folder, the `totals` (pages, sources, documented and stale in the page
  scope, the number of findings, removed paths cited, `builtAt` in UTC without milliseconds,
  and `packages` by package) and the findings, which equal `DocsFindings.run(root, config)`.
  - `root`: the repo root.
  - `config`: the normalised `docs` options; `out` and `sourceBase` fall back to `config.site`.
  - `out`: the output folder, checked by `outDir`.
  - `sourceBase`: passed to `sourceHref`.
  - `now`: the clock for `totals.builtAt`; default `() => new Date()`.

Used by: `site-cli.mjs`.

## Security

The site is a local or CI artifact: it carries the code's architecture and every doc's
`## Security` section. Keep the output folder out of version control and off public hosts.

## Tests

`site-build.test.mjs` builds a temporary repo with three packages, an app, a guide and a Next
config: the output-folder guard; the build's findings equal to `DocsFindings.run` in both layouts,
each on the report page; the Constants block in each format; checking before a build, after
one and after two (also into a folder of another name) giving the same findings;
`docs.site.packages` naming no package or a package outside the roots; `collect` and `cards`;
`sourceHref`; every file each layout writes and none outside the packages; the package-scoped
pages (data, nav script, breadcrumbs), the home cards, the per-package nav data, the package
labels in search, cross-folder symbol links, a removed path, the stale warning, highlighting,
and rebuilding over its own output but refusing a foreign folder.
