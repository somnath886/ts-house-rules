# scope.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Which files the house
rules cover. The comment, test and repo checks ask this class, so the scope
is defined once.

## `HouseScope`

Classifies files (source, test, declaration) and decides whether a path is
inside the checked tree, roots, comment roots and tested roots. Pure path
logic.

```ts
class HouseScope {
  static SOURCE_EXTENSIONS: string[]
  static TEST_EXTENSIONS: string[]
  static isTest(filePath: string): boolean
  static isDeclaration(filePath: string): boolean
  static isSource(filePath: string): boolean
  static isCode(filePath: string): boolean
  static baseName(filePath: string): string
  static siblings(filePath: string, settings: object): { doc: string; tests: string[] }
  static inTree(rel: string, settings: object): boolean
  static inRoots(rel: string, settings: object): boolean
  static inScope(filePath: string, root: string, settings: object): boolean
  static inCommentRoots(rel: string, settings: object): boolean
  static inCommentScope(filePath: string, root: string, settings: object): boolean
  static isTested(filePath: string, root: string, settings: object): boolean
}
```

- `SOURCE_EXTENSIONS`: `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`,
  `.cjs`.
- `TEST_EXTENSIONS`: `.test<ext>` for each source extension; classifies a
  file as a test (whether or not it is runnable).
- `isTest(filePath)`: ends with a `TEST_EXTENSIONS` entry.
  - `filePath`: absolute or root-relative path.
- `isDeclaration(filePath)`: a `.d.ts`, `.d.mts` or `.d.cts` file.
  - `filePath`: absolute or root-relative path.
- `isSource(filePath)`: a source extension, neither a test nor a declaration.
  - `filePath`: absolute or root-relative path.
- `isCode(filePath)`: a source or a test.
  - `filePath`: absolute or root-relative path.
- `baseName(filePath)`: the name without the test suffix or extension, the
  key of the source, doc and test triple (`reader.test.ts` → `reader`).
  - `filePath`: absolute or root-relative path.
- `siblings(filePath, settings)`: the absolute doc path and one test path
  per `settings.testExtensions` entry; existence is not checked.
  - `filePath`: absolute or root-relative path; the siblings sit in its
    folder.
  - `settings`: resolved settings; `testExtensions` is read.
- `inTree(rel, settings)`: inside the root, with no `skipDirs` segment and
  outside every `privateDirs` pattern. The gate of the naming rules. A
  folder named `coverage` or `build` is in the tree once the config's
  `skipDirs` leaves the name out.
  - `rel`: root-relative POSIX path.
  - `settings`: resolved settings.
- `inRoots(rel, settings)`: `inTree` and within one of `settings.roots`.
  - `rel`: root-relative POSIX path.
  - `settings`: resolved settings.
- `inScope(filePath, root, settings)`: a code file whose root-relative path
  is `inRoots`.
  - `filePath`: absolute or root-relative path.
  - `root`: the repository root.
  - `settings`: resolved settings.
- `inCommentRoots(rel, settings)`: `inTree` and within one of
  `settings.commentRoots` (the roots, unless the config sets them apart). A
  comment root need not be one of the roots.
  - `rel`: root-relative POSIX path.
  - `settings`: resolved settings.
- `inCommentScope(filePath, root, settings)`: a code file whose
  root-relative path is `inCommentRoots`. The gate of `no-comments` and of
  the repo check's comment scan.
  - `filePath`: absolute or root-relative path.
  - `root`: the repository root.
  - `settings`: resolved settings.
- `isTested(filePath, root, settings)`: `inScope` and within one of
  `settings.testedRoots`. The gate of `sibling-test` and of the orphan and
  missing test checks.
  - `filePath`: absolute or root-relative path.
  - `root`: the repository root.
  - `settings`: resolved settings.

Parameters throughout: `filePath` is absolute or root-relative, `rel` is
root-relative POSIX, `root` is the repository root, `settings` comes from
`HouseSettings.resolve`. None of the methods throws.

## Tests

`scope.test.mjs`: file classes, base names, siblings, skipped, private and
outside paths, roots and tested roots with a `*` pattern, comment roots set
apart from the roots, and a `coverage` folder checked once `skipDirs` is
replaced.
