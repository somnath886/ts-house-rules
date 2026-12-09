# site-links.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only, pure). Turns what the docs write in
backticks into links: repo paths (`src/site/site-tree.mjs:16-19`), sibling file names
(`docs-tree.md`) and exported names (`SiteLinks`, `SiteTree.pages()`). All hrefs are relative,
so the site works from `file://` and from any static host.

## `SiteLinks`

Resolves the paths and names a doc cites. The path roots and source extensions come in through `index`, so nothing is bound to one repo.

```ts
class SiteLinks {
  static LINE: RegExp
  static RELATIVE: RegExp
  static IDENTIFIER: RegExp
  static href(fromPage: string, toPage: string, hash?: string): string
  static rootOf(page: string): string
  static dirPage(dir: string): string
  static pathPattern(roots: string[]): RegExp
  static index(tree: Tree, { exists, scope, roots, extensions }?: IndexOptions): LinkIndex
  static pathRef(text: string, index: LinkIndex): { path; hash } | null
  static candidates(path: string, extensions: string[]): string[]
  static resolvePath(path: string, index: LinkIndex): Target
  static relativeRef(text: string, dir: string, index: LinkIndex): { kind: "page"; page } | null
  static symbolId(name: string): string
  static symbols(pages: { page; dir; names: string[] }[]): Map<string, Symbol[]>
  static symbolNames(text: string): string[]
  static resolveSymbol(
    text: string,
    from: { page; dir },
    symbols: Map<string, Symbol[]>,
  ): Symbol | null
}
type LinkIndex = {
  byFile: Map<string, string>
  dirs: Set<string>
  files: Set<string>
  prefixes: Set<string>
  exists: (path: string) => boolean
  scope: string[] | null
  path: RegExp
  extensions: string[]
}
type Target =
  | { kind: "page" | "dir"; page }
  | { kind: "file" }
  | { kind: "missing" }
  | { kind: "outside" }
type Symbol = { page; dir; id }
```

Paths:

- `href(fromPage, toPage, hash)`: `toPage` relative to `fromPage`'s folder.
  `rootOf(page)`: the `../` prefix back to the site root. `dirPage(dir)`:
  the folder's `index.html` (`index.html` for the root).
  - `fromPage`: the page the link is on.
  - `toPage`: the page linked to.
  - `hash`: an anchor; default none.
- `index(tree)`: `byFile` maps both a source and its `.md` to the page;
  `dirs` are the folders that have an index page; `prefixes` every folder
  that holds any file; `exists` the fallback for a path that is no page
  (a file the docs do not walk, such as an image), which `SiteBuild` answers
  from the disk; `scope` the folders the site covers (`null`: everything).
  By package the build passes the bases of `docs.site.packages`
  (`packages/*` gives `packages`).
- `pathRef(text)`: `text` is a repo path when `index.path` (`pathPattern`)
  matches it: it starts with a root and has no spaces, globs or braces. A `:12-30` / `:63,85` line suffix (`LINE`) and a
  trailing `/` are dropped; `#hash` is kept.
- `candidates(path)`: `path` as written, with each source extension, as
  `.md`, and as a folder's `index.*`, so import-style paths
  (`src/site/site-tree`) resolve too.
  - `path`: a repo path.
  - `extensions`: the source extensions to try.
- `resolvePath(path, index)`: `outside` when `index.scope` is set and the
  path is in none of its folders (a package doc citing `scripts/…` or `docs/…`): it renders as plain code and is never
  reported as removed. Otherwise the first candidate that has a page; else
  the folder's index page; else `file` when it exists without a doc
  (walked, or `exists`); else `missing`.
  - `path`: a repo path.
  - `index`: the link index (`index`).
- `relativeRef(text, dir, index)`: a bare or relative file name
  (`docs-tree.md`, `../b/bar.ts`, `RELATIVE`) resolved against the page's
  folder, when it lands on a page. Misses are not reported, since a bare
  name often means a file in another folder.
  - `text`: the code span's text.
  - `dir`: the citing page's folder.
  - `index`: the link index (`index`).

Symbols:

- `symbolId(name)`: the anchor of a ``## `name` `` heading: the call
  signature dropped (`wallet(text, input)` → `wallet`), other unsafe
  characters replaced by `-`.
  - `name`: a heading's text.
- `symbols(pages)`: every heading name (`pages[].names`, from
  `DocsExports.headings`) that is an identifier or `Owner.member`
  (`IDENTIFIER`), except `default`, mapped to the pages that define it.
  - `pages`: each page with its heading names.
- `symbolNames(text)`: what a code span could refer to: `KitFoo.run(x)` →
  `["KitFoo.run", "KitFoo"]`, `{ a }` → `[]`.
  - `text`: the code span's text.
- `resolveSymbol(text, from, symbols)`: for each candidate name, the
  definition on the same page, else the only one in the same folder, else
  the only one anywhere, and that last step only for a PascalCase or dotted
  name. A generic lowercase name (`accounts`, `helper`) is linked only
  locally, so prose that mentions it in passing is not linked to an
  unrelated file.
  - `text`: the code span's text.
  - `from`: the citing page, `{ page, dir }`.
  - `symbols`: the symbol index (`symbols`).

The parameters of the members described together above:

- `rootOf`:
  - `page`: a page path.
- `dirPage`:
  - `dir`: a folder, `""` for the root.

Used by: `site-markdown.mjs`, `site-html.mjs`, `site-build.mjs`.

Members that read the configured roots:

- `pathPattern(roots)`: the test for "this backticked text is a repo path": it starts with one
  of `roots` and has no spaces, globs or braces. No roots match nothing.
  - `roots`: `docs.roots`, `docs.guides` and `docs.site.linkRoots` (an app may add `public`).
- `index(tree, { exists, scope, roots, extensions })`: also stores `path` (`pathPattern(roots)`)
  and `extensions`, which `pathRef` and `resolvePath` read.
  - `tree`: `{ pages, files }`: the site's pages and every walked file, a `Set`.
  - `exists`: whether a path that is no page exists on disk.
  - `scope`: the folders the site covers, or `null`.
  - `roots`: the path roots.
  - `extensions`: `docs.extensions`.
- `pathRef(text, index)` and `candidates(path, extensions)` read the roots and extensions from
  their arguments.
  - `text`: the backticked text.
  - `index`: the link index.
  - `path`: a repo path.
  - `extensions`: the source extensions to try.

## Tests

`site-links.test.mjs`: hrefs and root prefixes, path recognition (line
suffixes, hashes, globs, prose), every `resolvePath` outcome including
extension-less and folder-index paths and paths outside a scope (existing
or not), relative references, the symbol index
and the resolution order.
