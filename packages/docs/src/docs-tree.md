# docs-tree.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). Walks the configured roots
and guides and pairs each source with its sibling doc: the sources without one, the docs
without a source and the sources that would share one doc. It only collects; the check
(`DocsFindings.run`) and the site (`site/site-build.mjs`) both judge and draw from this one walk.

## `DocsTree`

Reads the file system and never writes; `walk` returns nothing for a missing folder, and only a
folder that cannot be read throws.

```ts
class DocsTree {
  static SITE_MARKER: ".docs-site"
  static order(a: string, b: string): -1 | 0 | 1
  static isSiteOutput(root: string, rel: string, config: DocsOptions): boolean
  static walk(root: string, dir: string, config: DocsOptions, out?: string[]): string[]
  static files(root: string, config: DocsOptions): string[]
  static collect(root: string, config: DocsOptions): Tree
  static shadowed(
    duplicates: string[][],
    byStem: Map<string, string>,
    docStems: Set<string>,
    config: DocsOptions,
  ): string[]
  static duplicates(sources: string[], config: DocsOptions): string[][]
  static area(file: string): string
}
```

`Tree` is `{ files, sources, docs, pages, undocumented, orphans, duplicates, shadowed }`: every
walked file, every source, the `{ doc, source }` pairs, every doc as `{ doc, source, guide }`
(`source` is `null` for a guide or an orphan), the sources under `requireDocs` with no doc, the
docs with no source (guides and `standalone` names left out), the groups of sources sharing a
stem, and the members of those groups the doc does not pair with.

- `SITE_MARKER`: the file `house-docs build` writes into its output folder. A folder holding it
  is never walked, whatever it is called.
- `order(a, b)`: compares by UTF-16 code unit, the same in every locale.
  - `a`: one string.
  - `b`: the other.
- `isSiteOutput(root, rel, config)`: whether a folder is a docs site's output: inside
  `docs.site.out`, or holding `SITE_MARKER`. Checking after a build, or building twice, sees
  the same files as before the first build.
  - `root`: the absolute root.
  - `rel`: the folder, relative to it.
  - `config`: the options; `site.out` is read when present.
- `walk(root, dir, config, out)`: every file under `dir`, folder by folder in sorted order,
  skipping folders and files that start with `.`, `skipDirs` names, `privateDirs` paths,
  `ignore`d files and site output (`isSiteOutput`).
  - `root`: the absolute root.
  - `dir`: a folder relative to it, `""` for the root itself.
  - `config`: the options.
  - `out`: the list appended to; default a new one.
- `files(root, config)`: the files of every root and guide folder, each once (they may
  overlap), sorted by `order`. Guides add no source and no orphan, only pages for the site.
  - `root`: the absolute root.
  - `config`: the options; `roots` and `guides` are read.
- `collect(root, config)`: the `Tree`. A source is a `DocsScope.isSource` file outside the
  guides; a doc is any `.md` file and pairs with the source of the same stem (the last in path
  order when several share it).
  - `root`: the absolute root.
  - `config`: the options.
- `shadowed(duplicates, byStem, docStems, config)`: the sources under `requireDocs` that share
  a stem with the source a doc pairs with, but are not that source.
  - `duplicates`: from `duplicates`.
  - `byStem`: each stem's paired source.
  - `docStems`: the stems that have a doc.
  - `config`: the options.
- `duplicates(sources, config)`: the groups of two or more sources with one stem (`a.ts` beside
  `a.tsx`), which a single `a.md` cannot document.
  - `sources`: source paths.
  - `config`: the options.
- `area(file)`: the first two segments of a path (one for a top-level file), used to group the
  baselined docs in the summary and the site's coverage rows.
  - `file`: a relative path.

## Tests

`docs-tree.test.mjs`: the walk order and everything it skips (dot folders, `node_modules`,
snapshots, build output, private paths, ignored config files), a missing folder and the root
itself; overlapping roots and the guides; a site output skipped by its configured folder and by
its marker under any name; the pairing, every page, undocumented sources, orphans (a
standalone `CHANGELOG.md` and the guides left out), duplicates and the shadowed twin;
`requireDocs` narrower than `roots`; areas, ordering and duplicate groups.
