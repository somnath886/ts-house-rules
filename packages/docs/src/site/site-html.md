# site-html.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only, pure). The HTML around the rendered
docs: the page shell, the doc page header, folder, package and home pages, the report, and
the package, nav and search data. String templates; every value from a doc or a path goes
through `escape`.

## `SiteHtml`

String templates for every page. Each page function takes `site`, the resolved `docs.site` options, first: the name, the layout (`byPackage`), the chip tones and the report wording.

```ts
class SiteHtml {
  static ENTITIES: Record<string, string>
  static ICONS: Record<string, string>
  static CSS: string
  static REPORTED: string[]
  static escape(value: unknown): string
  static icon(name: string, className?: string): string
  static byPackage(site: Site): boolean
  static scripts(site: Site, root: string, pkg: Package | null): string
  static navLabel(site: Site, pkg: Package | null): string
  static shell(site: Site, { page, title, body, toc, pkg }: ShellOptions): string
  static crumbs(site: Site, page: string, dir: string, pkg?: Package | null): string
  static toc(headings: Heading[]): string
  static tone(site: Site, text: string): Tone
  static chip(text: string, tone: Tone): string
  static chips(site: Site, layer: string | null, limit?: number): string[]
  static docPage(
    site: Site,
    { entry, layer, sourceHref, body, headings, stale, pkg }: DocOptions,
  ): string
  static count(dirs: Dirs, path: string): number
  static plural(count: number, word: string): string
  static folderCards(page: string, node: DirNode, dirs: Dirs): string
  static fileRows(site: Site, page: string, pages: Page[], info: Info): string
  static listing(site: Site, page: string, node: DirNode, dirs: Dirs, info: Info): string
  static dirPage(site: Site, node: DirNode, dirs: Dirs, info: Info, pkg?: Package | null): string
  static percent(part: number, whole: number): string
  static stat(label: string, value: unknown, { href, icon, tone }?: StatOptions): string
  static coverageLine(card: Card): string
  static packageCard(page: string, card: Card): string
  static packagePage(site: Site, card: Card, dirs: Dirs, info: Info, files?: string[]): string
  static treeHome(site: Site, totals: Totals, dirs: Dirs, info: Info): string
  static packagesHome(site: Site, totals: Totals, cards: Card[]): string
  static pageLink(page: string, entry: Page): string
  static group(path: string): string
  static bar(part: number, whole: number): string
  static details(title: string, count: number, items: string): string
  static inline(text: string): string
  static coverageNote(site: Site): string
  static findingLink(page: string, finding: Finding, pages: Map<string, Page>): string
  static byDoc(findings: Finding[]): Map<string, Finding[]>
  static otherFindings(page: string, findings: Finding[], pages: Map<string, Page>): string
  static report(site: Site, report: Report): string
  static navData(dirs: Dirs, path?: string): NavNode
  static packagesData(cards: Card[]): { k: string; n: string; h: string }[]
  static searchData(entries: Page[], symbols: Symbols, packages?: Package[]): unknown[][]
  static dataScript(name: string, value: unknown): string
}
type NavNode = { n: string; p: string; d: NavNode[]; f: { n: string; h: string }[] }
type Card = Package & { sources: number; documented: number }
type Report = {
  coverage: CoverageRow[]
  findings: Finding[]
  pages: Map<string, Page>
  missing: Map<string, Set<Page>>
}
```

`Package` is `SiteTree`'s (`key`, `dir`, `name`, `description`); a `Card`
adds the package's source and documented counts (`SiteBuild.cards`).

Chrome:

- `shell`: the document frame. `SiteClient.boot()` runs inline in `<head>`
  before the stylesheet, so a saved theme applies before first paint (no
  flash). Top bar: the drawer button (`#menu`, phones only), the brand, the
  search box with its `⌘K` hint, the report link and the theme toggle
  (`#theme`, sun and moon icons, the stylesheet shows one). Then `#nav`,
  `main`, the contents column and the drawer `#backdrop`, and the scripts:
  `packages.js`, the page's package tree `nav-<key>.js` when `pkg` is given,
  `search.js` and `docs.js`. `data-root` (the `../` prefix), `data-page`
  and, inside a package, `data-package` (its key) tell `SiteClient` where
  it is. Every asset href is relative. `site.name` is the brand and the
  title suffix.
  - `site`: the resolved site options.
  - `body`: the page's main HTML.
  - `page`: the page being written; links are relative to it.
  - `title`: the page title, before the site name.
  - `toc`: the contents column's HTML.
- `icon(name)`: an inline stroke SVG from `ICONS` (fixed markup, never doc
  text). `toc` (level two and three headings, symbols in monospace).
  - `name`: a key of `ICONS`.
  - `className`: the SVG's class; default `icon`.
- `crumbs(page, dir, pkg)`: "Packages" (the home page) first, then, when
  `dir` is inside `pkg`, the package's `name` linking to its page, then each
  folder below the package. Without a package every segment of `dir` is
  listed.
  - `site`: the resolved site options.
  - `page`: the page being written; links are relative to it.
- `tone(text)` / `chip` / `chips(layer)`: the `Layer:` parenthetical split
  on `,` and `;` into chips (at most `limit`). A one- or two-word part is
  coloured by its role (`TONES`: server amber, client blue, shared/pure
  green, print/export violet, tooling slate); a longer phrase ("no runtime
  docx import") stays neutral, so a passing word does not colour it.
  - `site`: the resolved site options.

Pages:

- `docPage`: breadcrumbs (through `pkg`), then the rendered doc with a header inserted right
  after its `h1`: the chips and a source button (`sourceHref`, or the doc
  path for a doc with no source), and a callout listing stale headings.
  - `site`: the resolved site options.
  - `body`: the page's main HTML.
  - `entry`: the page.
  - `headings`: the page's headings, from `SiteMarkdown.context`.
  - `layer`: the `Layer:` parenthetical, or `null`.
  - `pkg`: the page's package, or `null`.
  - `stale`: the names the check's `stale` findings report for this doc.
- `folderCards` (a card per subfolder with its page count, `count` and
  `plural`, and a preview of its own subfolders), `fileRows` (a row per
  page: name, summary from `info`, chips), and `listing` (both, under
  "Folders" and "Files").
  - `page`: the page being written; links are relative to it.
  - `node`: the folder's `DirNode`.
  - `dirs`: the folder map (`SiteTree.directories`).
- `dirPage`: the folder's title and counts, then `listing`; with `pkg` it
  carries that package's tree and breadcrumbs.
  - `site`: the resolved site options.
  - `node`: the folder's `DirNode`.
  - `dirs`: the folder map (`SiteTree.directories`).
  - `info`: layer and summary per page.
  - `pkg`: the page's package, or `null`.
- `coverageLine(card)`: "N source files · M documented (P%)", or "No source
  files" (a package that ships only CSS).
  - `card`: a package with its coverage (`SiteBuild.cards`).
- `packageCard(page, card)`: a home card: the package icon, `name`,
  `description` and `coverageLine`, linking to the package page.
  - `page`: the page being written; links are relative to it.
  - `card`: a package with its coverage (`SiteBuild.cards`).
- `packagePage(card, dirs, info, files)`: `packages/<key>/index.html`,
  the page a package is selected on. "Package", its `name`, `description`
  and `coverageLine`, then the `listing` of its `SiteTree.top` folder (its
  `src/`, said as "showing src/"). A package with no doc pages says so and
  lists `files` (its other files, such as the theme's CSS) without links.
  The sidebar is the package's own tree.
  - `site`: the resolved site options.
  - `card`: a package with its coverage (`SiteBuild.cards`).
  - `dirs`: the folder map (`SiteTree.directories`).
  - `info`: layer and summary per page.
- `report`: four `stat` tiles (coverage as `percent`, stale headings,
  undocumented sources, removed paths); coverage per area with a `bar`; the
  check's findings, which are `DocsFindings.run`'s list unfiltered by the
  baseline: `stale` as rows, `parse` as a list, `nodoc` per folder, and every
  other rule under "Other findings" (`otherFindings`); then removed paths
  grouped by their first three segments (`group`). Folders and groups are
  `details` with a count; a finding or citation with a page links to it.
- `REPORTED`: the rules the report shows in their own section (`stale`,
  `parse`, `nodoc`); `otherFindings` lists the rest.
- `findingLink(page, finding, pages)`: a link to the page of the finding's
  doc, or the doc path as code when the site has no page for it (a doc
  outside the packages).
  - `page`: the page the link is on.
  - `finding`: a check finding.
  - `pages`: the site's pages by doc path.
- `byDoc(findings)`: the findings grouped by doc, in order.
  - `findings`: check findings.
- `otherFindings(page, findings, pages)`: one `details` per rule, one line
  per finding with its doc, name and message.
  - `page`: the report page.
  - `findings`: the findings outside `REPORTED`.
  - `pages`: the site's pages by doc path.
- `navData(dirs, path)`: the tree below `path` in short keys (`n` name,
  `p` path, `d` folders, `f` files with `h` href), root-relative; an empty
  node for a path with no pages. The site writes one per package
  (`assets/nav-<key>.js`, rooted at `SiteTree.top`), so a page loads only
  its own package's tree.
  - `dirs`: the folder map (`SiteTree.directories`).
  - `path`: the folder the tree starts at; default the root.
- `packagesData(cards)`: `k` key, `n` name, `h` package page, for the
  switcher and the home sidebar (`assets/packages.js`).
  - `cards`: the packages with their coverage.
- `searchData(entries, symbols, packages)`: one row per page and per
  symbol: `[name, href, kind, path, pkg]`. Inside a package, `path` is
  relative to the package folder and `pkg` is its `name`; elsewhere `path`
  is the repo path and `pkg` is `""`.
- `dataScript(name, value)`: `window.<name> = <json>`. The data ships as
  scripts, not JSON fetched at runtime, because `fetch` of a `file://` URL
  is blocked, and the site must open straight from disk.
  - `name`: the global it sets (`DOCS_NAV`, `DOCS_SEARCH`, `DOCS_PACKAGES`).
  - `value`: the data, written as JSON.
- `CSS`: `SiteStyle.css()`.

The parameters of the members described together above:

- `escape`:
  - `value`: anything; `null` and `undefined` give an empty string.
- `toc`:
  - `headings`: the page's headings, from `SiteMarkdown.context`.
- `plural`:
  - `count`: how many.
  - `word`: the noun; `s` is added unless the count is one.
- `listing`:
  - `site`: the resolved site options.
  - `page`: the page being written; links are relative to it.
  - `node`: the folder's `DirNode`.
  - `dirs`: the folder map (`SiteTree.directories`).
  - `info`: layer and summary per page.
- `percent`:
  - `part`: the counted part.
  - `whole`: the total.
- `stat`:
  - `label`: the tile's caption.
  - `value`: the figure shown.
  - `href`: where the tile links, or `null`.
  - `icon`: a key of `ICONS`; default `pulse`.
  - `tone`: the icon's colour; default `blue`.
- `pageLink`:
  - `page`: the page the link is on.
  - `entry`: the page linked to; the text is its source, else its doc.
- `bar`:
  - `part`: the counted part.
  - `whole`: the total.
- `details`:
  - `title`: the summary text.
  - `count`: the number shown beside it.
  - `items`: the list items' HTML.

Used by: `site-build.mjs`.

Members that read the site options:

- `byPackage(site)`: whether the site has a section per package (`site.packages` is not empty).
  - `site`: the resolved site options.
- `scripts(site, root, pkg)`: the data scripts a page loads: `nav.js` as one tree;
  `packages.js` and the page's `nav-<key>.js` by package.
  - `site`: the resolved site options.
  - `root`: the `../` prefix to the site root.
  - `pkg`: the page's package, or `null`.
- `navLabel(site, pkg)`: the nav's accessible name.
  - `site`: the resolved site options.
  - `pkg`: the page's package, or `null`.
- `treeHome(site, totals, dirs, info)`: the home of one tree: four stat tiles and the root
  listing.
  - `site`: the resolved site options.
  - `totals`: the build totals.
  - `dirs`: the folder map.
  - `info`: layer and summary per page.
- `packagesHome(site, totals, cards)`: the home by package: one card per package.
  - `site`: the resolved site options.
  - `totals`: the build totals.
  - `cards`: the packages with their coverage.
- `inline(text)`: text with backticked spans as `<code>`, everything escaped.
  - `text`: a sentence from the config.
- `coverageNote(site)`: the sentence under the report's Coverage heading:
  `site.coverageNote`, else one that names `site.checkCommand`.
  - `site`: the resolved site options.
- `report(site, report)`: shows the "Required, missing" column only when
  `site.requiredDirs` is set, and names `site.checkCommand`.
  - `site`: the resolved site options.
  - `report`: the coverage rows, the check's findings, the pages by doc path and the removed
    paths with the pages citing them.
- `searchData(entries, symbols, packages)`: rows of four columns as one tree, and five (the
  path inside the package, then the package name) by package.
  - `entries`: the pages.
  - `symbols`: the symbol index.
  - `packages`: the packages, empty as one tree.
- `tone(site, text)` and `chips(site, layer, limit)` read `site.tones`; `chip(text, tone)` no
  picks no tone itself: the tones are `docs.site.tones`.
  - `text`: a chip's text.
  - `layer`: the `Layer:` parenthetical.
  - `limit`: the most chips to return.
  - `tone`: the chip's colour.

## Security

Docs quote HTML and user-facing strings, paths come from the file system,
and package names and descriptions from `package.json`. Every interpolated
value is escaped. The data scripts are separate
`.js` files, so a `</script>` inside a name cannot close a tag. The only
inline script is the fixed `SiteClient.boot()`, and the only inline style
is a coverage bar's numeric width.

## Tests

`site-html.test.mjs`: escaping, the shell (relative assets, the boot script
before the stylesheet, every element the client looks up, the package
scripts), icons, chip tones and splitting, the doc page variants (source,
no source, stale), breadcrumbs with and without a package, the package-scoped shell and folder
page, the home cards and summary, the package page (with its `src/`
listing, and empty with its files), the report (findings with and without a page, the
"Other findings" section and its absence), the nav data for the root,
a package and a missing path, the packages data, search rows with and
without package labels, and `dataScript`.
