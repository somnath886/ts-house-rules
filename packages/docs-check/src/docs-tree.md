# docs-tree.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Walks the configured
roots and pairs each source with its sibling doc: the sources without one, the docs without a
source and the sources that would share one doc. The collection half of the oi-frontend-toolkit
`docs-tree.mjs`; its site parts (pages, titles, packages, coverage) are not ported.

## `DocsTree`

Reads the file system and never writes; `walk` returns nothing for a missing folder, and only a
folder that cannot be read throws.

```ts
class DocsTree {
  static order(a: string, b: string): -1 | 0 | 1
  static walk(root: string, dir: string, config: DocsOptions, out?: string[]): string[]
  static files(root: string, config: DocsOptions): string[]
  static collect(root: string, config: DocsOptions): Tree
  static duplicates(sources: string[], config: DocsOptions): string[][]
  static area(file: string): string
}
```

`Tree` is `{ sources, docs, undocumented, orphans, duplicates }`: every source, the
`{ doc, source }` pairs, the sources under `requireDocs` with no doc, the docs with no source
(guides and `standalone` names left out), and the groups of sources sharing a stem.

- `order(a, b)`: compares by UTF-16 code unit, the same in every locale.
  - `a`: one string.
  - `b`: the other.
- `walk(root, dir, config, out)`: every file under `dir`, folder by folder in sorted order,
  skipping folders and files that start with `.`, `skipDirs` names, `privateDirs` paths and
  `ignore`d files.
  - `root`: the absolute root.
  - `dir`: a folder relative to it, `""` for the root itself.
  - `config`: the options.
  - `out`: the list appended to; default a new one.
- `files(root, config)`: the files of every root, each once (roots may overlap), sorted by
  `order`.
  - `root`: the absolute root.
  - `config`: the options; `roots` is read.
- `collect(root, config)`: the `Tree`. A source is a `DocsScope.isSource` file outside the
  guides; a doc is any `.md` file and pairs with the source of the same stem.
  - `root`: the absolute root.
  - `config`: the options.
- `duplicates(sources, config)`: the groups of two or more sources with one stem (`a.ts` beside
  `a.tsx`), which a single `a.md` cannot document.
  - `sources`: source paths.
  - `config`: the options.
- `area(file)`: the first two segments of a path (one for a top-level file), used to group the
  baselined docs in the summary.
  - `file`: a relative path.

## Tests

`docs-tree.test.mjs`: the walk order and everything it skips (dot folders, `node_modules`,
snapshots, build output, private paths, ignored config files), a missing folder and the root
itself; overlapping roots; the pairing, undocumented sources, orphans (a standalone
`CHANGELOG.md` and the guides left out) and duplicates; `requireDocs` narrower than `roots`;
areas, ordering and duplicate groups.
