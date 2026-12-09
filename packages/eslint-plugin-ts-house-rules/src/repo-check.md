# repo-check.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. One walk over the
repository that repeats the file-level rules where ESLint does not look or
was silenced: directory names, `.md` names, files ESLint ignores, comments
behind an `eslint-disable`, orphan and missing tests, and the lib layout.
Its result is compared with the baseline (`baseline.mjs`). Every path and
list comes from the settings.

## `HouseRepoCheck`

The repository-wide walk behind `house-repo-check`: lists the files, runs
the shared rule logic on each and returns one violation line per problem.
Reads files and runs `git`; never writes.

```ts
class HouseRepoCheck {
  static QUALIFIER: RegExp
  static WALK_SKIP: Set<string>
  static isGit(root: string): boolean
  static gitFiles(root: string): string[]
  static walk(root: string, settings: object, dir?: string): string[]
  static files(root: string, settings: object): string[]
  static badDirPaths(rel: string, settings: object): string[]
  static qualifierPattern(settings: object): RegExp | null
  static sourceNamed(dir: string, name: string): boolean
  static hasSource(dir: string, base: string, settings: object): boolean
  static listedNames(base: string, settings: object): string[]
  static testHasSource(dir: string, base: string, settings: object): boolean
  static comments(text: string, program: object): { line: number; body: string }[]
  static naming(rel: string, program: object | null, settings: object): string[]
  static layout(rel: string, settings: object): string[]
  static structure(
    root: string,
    rel: string,
    text: string,
    program: object,
    settings: object,
  ): string[]
  static violations(
    root: string,
    files: string[],
    parse: (text: string, filePath: string) => object,
    settings: object,
  ): string[]
}
```

- `QUALIFIER`: one trailing kebab qualifier (`.load`).
- `WALK_SKIP`: `.git`, `node_modules`, never walked.
- `isGit(root)`: `root` is inside a git work tree; `false` when git is
  missing or the folder is not a repository.
  - `root`: the folder git is asked about.
- `gitFiles(root)`: tracked and untracked-but-not-ignored files below
  `root` (`git ls-files --cached --others --exclude-standard`), so ignored
  folders are never checked; deleted files are dropped.
  - `root`: the repository root; the paths are relative to it.
- `walk(root, settings, dir)`: the file-system fallback outside git,
  skipping `WALK_SKIP` (whatever the config says) and `settings.skipDirs`.
  - `root`: the repository root.
  - `settings`: resolved settings; `skipDirs` is read.
  - `dir`: the folder to walk, relative; default the root.
- `files(root, settings)`: `gitFiles` or `walk`, sorted.
  - `root`: the repository root.
  - `settings`: resolved settings, for `walk`.
- `badDirPaths(rel, settings)`: each failing directory as a path prefix, so
  a bad folder is reported once.
  - `rel`: root-relative path of a file.
  - `settings`: resolved settings; `naming` is read.
- `qualifierPattern(settings)`: a regex for one trailing configured
  qualifier other than `test` and `d` (such as `.parity`), or `null`.
  - `settings`: resolved settings; `naming.qualifiers` is read.
- `sourceNamed(dir, name)`: a source with exactly this name and any source
  extension exists in `dir`.
  - `dir`: the absolute folder.
  - `name`: the name without extension.
- `hasSource(dir, base, settings)`: a source named `base`, or `base` without
  a configured qualifier, exists in `dir`.
  - `dir`: the absolute folder.
  - `base`: the name without extension.
  - `settings`: resolved settings, for `qualifierPattern`.
- `listedNames(base, settings)`: `base`, then `base` with each trailing
  configured qualifier dropped in turn (`Shell.harness.parity`,
  `Shell.harness`, `Shell`). A qualifier that is not configured stops it.
  - `base`: a test's base name.
  - `settings`: resolved settings, for `qualifierPattern`.
- `testHasSource(dir, base, settings)`: a test's base names a source, by
  `settings.orphanTests`:
  - `free` (default): itself, or with one kebab qualifier dropped after an
    optional configured qualifier (`reader.load` → `reader`,
    `Shell.tz.parity` → `Shell`);
  - `listed`: one of its `listedNames`, so only qualifiers in
    `naming.qualifiers` may sit between the source's name and `.test`;
  - `exact`: itself, so `reader.load.test.ts` needs a `reader.load` source.
  - `dir`: the test's absolute folder.
  - `base`: the test's base name (`HouseScope.baseName`).
  - `settings`: resolved settings; `orphanTests` and `naming.qualifiers` are
    read.
- `comments(text, program)`: every comment with its line, plus a `#!` line
  when the program lacks it.
  - `text`: the file's source text.
  - `program`: its parsed program; `comments` is read.
- `naming(rel, program, settings)`: `HouseFileCheck.problems` as
  `"<kind> <path>"` lines (directories left out) plus `index <path>` for an
  index file that does more than re-export.
  - `rel`: root-relative path.
  - `program`: the parsed program, or `null` for a `.md` file.
  - `settings`: resolved settings.
- `layout(rel, settings)`: `lib-layout <path>` for a misplaced file in the
  lib folder, when the layout is on.
  - `rel`: root-relative path.
  - `settings`: resolved settings; `libLayout` is read.
- `structure(root, rel, text, program, settings)`: in a tested root,
  `orphan-test <path>` and `missing-test <path>` (type-only sources excepted);
  in every comment root (`HouseScope.inCommentRoots`),
  `comment <path>:<line>` for each comment the suppressions do not allow
  (a listed directive for a rule in `settings.suppressible` is allowed);
  in a root that is not a comment root, the same line for each directive
  `HouseCommentCheck.lockProblem` refuses: one that would silence a rule
  under `settings.suppressionPrefix` (`house/*` by default; a string or a
  list). Plain comments there are not reported.
  - `root`: the repository root.
  - `rel`: root-relative path of a code file.
  - `text`: its source text.
  - `program`: its parsed program.
  - `settings`: resolved settings.
- `violations(root, files, parse, settings)`: the sorted lines for every
  file in the roots or the comment roots. In the roots: `dir`, naming kinds
  for code and `.md` files, `lib-layout`, the test lines, and a comment
  line for a directive that silences a house rule. In the comment roots:
  the comment lines. `parse` for a code file in either that does not
  parse. Other files count through their directories only. Comment lines
  carry the line number; the baseline keeps them as a count per file
  (`HouseBaseline`).
  - `root`: the repository root.
  - `files`: root-relative paths (`files`).
  - `parse`: `HouseParser.create()`'s function.
  - `settings`: resolved settings.

None of the methods throws except on unreadable files.

## Tests

`repo-check.test.mjs`: a naming fixture and a structure fixture in real
temporary git repositories, a plain folder walk with the Next layout, a
repository with tracked `coverage` and `build` folders inside a root
(skipped by default, checked once `skipDirs` is replaced, in git and in a
plain walk), comment roots narrower than the roots and outside them, the
house rule lock kept in every root (locked, bare, unlisted and block
directives reported, plain comments and other rules' directives not), the
a list of two suppression prefixes (both namespaces locked in and outside
the comment roots, a third left open, a listed rule of the second honoured
only while suppressible, nothing locked with `[]`), the three orphan test
modes, a listed suppression of a suppressible house rule,
the helpers, and this package checked against its own baseline.
