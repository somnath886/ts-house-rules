# site-tree.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only). The site's page model, drawn from the
check's own walk (`DocsTree.collect`): the pages in walk order, the packages of a monorepo, the
folder tree and the coverage rows.

## `SiteTree`

Every function takes what it reads as arguments; nothing is read at import time.

```ts
class SiteTree {
  static EACH: "/*"
  static manifest(root: string, dir: string): Package | null
  static packageDirs(root: string, pattern: string): string[]
  static packages(root: string, patterns: string[], config: DocsOptions): Package[]
  static scope(patterns: string[]): string[]
  static packageOf(path: string, packages: Package[]): Package | null
  static top(dirs: Map<string, DirNode>, path: string): string
  static walkOrder(dirs: string[]): (a: string, b: string) => number
  static pages(tree: Tree, config: DocsOptions, scope?: string[] | null): Page[]
  static sources(tree: Tree, scope?: string[] | null): string[]
  static undocumented(findings: Finding[]): string[]
  static ensure(dirs: Map<string, DirNode>, path: string): DirNode
  static directories(pages: Page[]): Map<string, DirNode>
  static coverage(sources: string[], undocumented: string[], requiredDirs?: string[]): CoverageRow[]
}
type Page = { page; doc; source: string | null; title; dir; guide: boolean }
type DirNode = { path: string; dirs: Set<string>; pages: Page[] }
type Package = { key: string; dir: string; name: string; description: string }
type CoverageRow = { area; sources; documented; requiredMissing }
```

- `EACH`: the `/*` suffix of a `docs.site.packages` entry: every folder below.
- `manifest(root, dir)`: the `Package` of `dir`, or `null` when it holds no `package.json`.
  `name` falls back to the folder name, `description` to `""`.
  - `root`: the repo root.
  - `dir`: the folder, relative to the root.
- `packageDirs(root, pattern)`: the folders a pattern names: each folder below `base` for
  `base/*`, sorted by name (dot folders left out), or the pattern itself.
  - `root`: the repo root.
  - `pattern`: one `docs.site.packages` entry.
- `packages(root, patterns, config)`: every package the patterns name, in pattern order.
  - `root`: the repo root.
  - `patterns`: `docs.site.packages`.
  - `config`: the normalised `docs` options; `roots` is read.
  - Throws, naming `docs.site.packages`, when an entry finds no folder with a `package.json`,
    when two packages share a folder name (it keys `nav-<key>.js`), or when a package lies
    outside `docs.roots` (its docs would never be checked).
- `scope(patterns)`: the folders links are resolved inside (`packages/*` gives `packages`).
  - `patterns`: `docs.site.packages`.
- `packageOf(path, packages)`: the package whose folder holds `path` (or is `path`), else
  `null`.
  - `path`: a repo-relative path.
  - `packages`: from `packages`.
- `top(dirs, path)`: `path`, or the first folder below it that holds more than one folder or
  any page, following folders that hold only one folder (`packages/core` →
  `packages/core/src`). A path with no `DirNode` is returned as is.
  - `dirs`: from `directories`.
  - `path`: a folder.
- `walkOrder(dirs)`: a comparator for the order a walk of `dirs` meets paths: by the first of
  `dirs` that holds the path, then folder by folder (so `a/x/z.md` comes before `a/x-y.md`).
  - `dirs`: the walked folders, in order.
- `pages(tree, config, scope)`: one `Page` per doc of the tree, in `walkOrder` of the scope
  (else the roots, then the guides): `foo.ts.html` for `foo.md` beside `foo.ts`, or
  `README.md.html` for a doc with no source, so `index.tsx.html` never collides with a folder's
  `index.html`. Titles come from `DocsRoutes.title`.
  - `tree`: from `DocsTree.collect`.
  - `config`: the normalised `docs` options.
  - `scope`: the package folders, or `null` for every doc.
- `sources(tree, scope)`: the tree's sources inside the scope.
  - `tree`: from `DocsTree.collect`.
  - `scope`: the package folders, or `null` for every source.
- `undocumented(findings)`: the sources of the `nodoc` findings, so the site's coverage counts
  exactly what the check reports.
  - `findings`: from `DocsFindings.run`.
- `ensure(dirs, path)`: the `DirNode` for `path`, creating it and linking it into every
  ancestor up to the root `""`.
  - `dirs`: the folder map.
  - `path`: a folder.
- `directories(pages)`: one `DirNode` per folder that holds a page, plus all of their
  ancestors.
  - `pages`: the site's pages.
- `coverage(sources, undocumented, requiredDirs)`: per area (`DocsTree.area`), how many
  sources there are, how many have a doc, and `requiredMissing`, the undocumented ones inside
  `requiredDirs`. Sorted by area.
  - `sources`: the sources.
  - `undocumented`: the sources with no doc.
  - `requiredDirs`: `docs.site.requiredDirs`.

Used by: `site-links.mjs`, `site-html.mjs`, `site-build.mjs`.

## Tests

`site-tree.test.mjs` builds a temporary tree: the pages in walk order with their titles, the
scoped pages and sources, the walk comparator, the sources of `nodoc` findings, package
discovery and its refusals (nothing found, a shared folder name, a package outside the roots),
`packageOf`, `top`, the directory tree and the coverage rows.
