# docs-scope.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Answers what a path is
under the house config (`DocsConfig`): a source, a test, ignored, private, a guide, a path that
needs a doc, or a standalone doc, and which base name a source, its test and its doc share.
Paths are posix and relative to the root. Replaces the oi-frontend-toolkit's
`ConventionsScope`, whose fixed roots and extensions became options.

## `DocsScope`

Pure path classification; never throws.

```ts
class DocsScope {
  static DECLARATION: RegExp
  static within(rel: string, dir: string): boolean
  static testSuffix(file: string, config: DocsOptions): string | null
  static isTest(file: string, config: DocsOptions): boolean
  static isSource(file: string, config: DocsOptions): boolean
  static baseName(file: string, config: DocsOptions): string
  static stem(file: string, config: DocsOptions): string
  static glob(pattern: string): RegExp
  static ignored(rel: string, config: DocsOptions): boolean
  static isPrivate(rel: string, config: DocsOptions): boolean
  static isGuide(rel: string, config: DocsOptions): boolean
  static needsDoc(rel: string, config: DocsOptions): boolean
  static isStandalone(rel: string, config: DocsOptions): boolean
}
```

- `DECLARATION`: a `.d.ts`, `.d.mts` or `.d.cts` file, never a source.
- `within(rel, dir)`: whether `rel` is `dir` or inside it, on segment boundaries
  (`packages/core-extra` is not within `packages/core`). The empty `dir` holds everything.
  - `rel`: a relative path.
  - `dir`: a relative folder, `""` for the root.
- `testSuffix(file, config)`: the `<infix><extension>` a test file ends with
  (`.test.tsx`), or `null`.
  - `file`: a path.
  - `config`: the options; `testInfixes` and `extensions` are read.
- `isTest(file, config)`: whether `testSuffix` finds one.
  - `file`: a path.
  - `config`: the options.
- `isSource(file, config)`: an `extensions` file that is neither a test nor a declaration file.
  - `file`: a path.
  - `config`: the options.
- `baseName(file, config)`: the name without its test suffix or last extension
  (`Badge.spec.tsx` and `Badge.tsx` give `Badge`, `row.parity.ts` gives `row.parity`).
  - `file`: a path.
  - `config`: the options.
- `stem(file, config)`: the folder and `baseName`; a source and its doc share it.
  - `file`: a path.
  - `config`: the options.
- `glob(pattern)`: a regular expression for a glob: `*` and `?` stay in one segment, `**`
  crosses folders and `**/` may match nothing.
  - `pattern`: the glob.
- `ignored(rel, config)`: whether a file matches an `ignore` glob; a glob with a `/` is matched
  against the whole path, one without against the base name.
  - `rel`: the file's relative path.
  - `config`: the options.
- `isPrivate(rel, config)`: whether the path is within a `privateDirs` entry.
  - `rel`: a relative path.
  - `config`: the options.
- `isGuide(rel, config)`: whether the path is within a `guides` folder.
  - `rel`: a relative path.
  - `config`: the options.
- `needsDoc(rel, config)`: whether the path is within a `requireDocs` folder.
  - `rel`: a source path.
  - `config`: the options.
- `isStandalone(rel, config)`: whether the doc's base name is in `standalone`.
  - `rel`: a doc path.
  - `config`: the options.

## Tests

`docs-scope.test.mjs`: segment-bound folder matching and the empty root; private, guide,
required and standalone paths; sources, tests and declaration files for every extension; base
names and stems with test infixes and extra dots; ignore globs on base names and paths, `?`,
and `**/` matching no folder.
