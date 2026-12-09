# naming.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The naming convention as
pure functions of a root-relative path and the resolved `naming` settings:
component files PascalCase (or kebab with `componentCase: "kebab"`), every
other file and every directory kebab-case, configured exceptions allowed.

## `HouseNaming`

Decides whether a file or directory name follows the convention and what
the fixed name would be. Pure: reads only the path and the settings.

```ts
class HouseNaming {
  static KEBAB: RegExp
  static PASCAL: RegExp
  static parts(fileName: string): { base: string; suffixes: string[]; ext: string }
  static isCode(fileName: string): boolean
  static isTest(fileName: string): boolean
  static isConfig(fileName: string): boolean
  static patterns(value: string | string[] | undefined): string[]
  static placed(dir: string, entry: object): boolean
  static isReserved(rel: string, naming: object, component?: boolean): boolean
  static dirOk(segment: string, naming: object): boolean
  static badDirs(rel: string, naming: object): string[]
  static fileProblem(rel: string, component: boolean, naming: object): string | null
  static kebab(name: string): string
  static pascal(name: string): string
  static renamed(rel: string, problem: string): string
  static generatedBy(rel: string, naming: object): string | null
}
```

Parameters: `rel` is root-relative POSIX, `naming` is the resolved
`settings.naming` (with `dirRegexes`). None of the methods throws.

- `KEBAB`: `^[a-z0-9]+(?:-[a-z0-9]+)*$`. `PASCAL`: `^[A-Z][A-Za-z0-9]*$`.
- `parts(fileName)`: the name split on dots: the first piece, the middle
  qualifiers, the last extension.
  - `fileName`: a file name or path; only the base name is read.
- `isCode(fileName)`: a source extension (`HouseScope.SOURCE_EXTENSIONS`).
  - `fileName`: a file name or path.
- `isTest(fileName)`: a `test` qualifier.
  - `fileName`: a file name or path.
- `isConfig(fileName)`: the last qualifier is `config`.
  - `fileName`: a file name or path.
- `patterns(value)`: a pattern option as a list: a string becomes a list of
  one, a list stays, nothing becomes `[]`.
  - `value`: an `under` or `at` value of a reserved entry.
- `placed(dir, entry)`: whether a reserved entry applies in a directory:
  anywhere when it sets neither `under` nor `at`; else when `dir` is within
  one of its `under` patterns (that folder or any folder below it) or is
  exactly one of its `at` patterns (the file sits directly in that folder;
  `.` is the root).
  - `dir`: the root-relative directory of the file.
  - `entry`: a `naming.reserved` entry; `under` and `at` are read, each a
    pattern or a list of patterns.
- `isReserved(rel, naming, component)`: a `naming.reserved` entry matches:
  its `stems` hold the base name or its `files` globs match the file name,
  and the entry is `placed` in the file's directory. An entry
  with `entry: true` (an app entry such as Vite's `main.tsx`) matches only
  while the file is not a component module; one that exports a component
  gets the normal component-case check.
  - `rel`: root-relative POSIX path.
  - `naming`: the resolved naming settings; `reserved` is read.
  - `component`: whether the file is a component module; default `false`.
- `dirOk(segment, naming)`: kebab-case or matches a `naming.dirPatterns`
  regex.
  - `segment`: one directory name.
  - `naming`: the resolved naming settings; `dirRegexes` is read.
- `badDirs(rel, naming)`: the failing directory segments of `rel`.
  - `rel`: root-relative POSIX path.
  - `naming`: the resolved naming settings.
- `fileProblem(rel, component, naming)`: `null` when the name is fine, else
  - `"suffix"`: a qualifier outside `naming.qualifiers` (a test may add kebab
    qualifiers before `.test`; a final `.config` is always allowed);
  - `"case"`: a test or non-code file that is neither kebab nor PascalCase;
  - `"pascal"`: a component module that is not PascalCase;
  - `"kebab"`: any other code or config file that is not kebab-case.
    Reserved names skip the case checks.
  - `rel`: root-relative POSIX path.
  - `component`: whether the file is a component module.
  - `naming`: the resolved naming settings.
- `kebab(name)`: case conversion (`useThing` → `use-thing`).
  - `name`: the name to convert.
- `pascal(name)`: case conversion (`dropdown-menu` → `DropdownMenu`).
  - `name`: the name to convert.
- `renamed(rel, problem)`: the file name with its base converted for a
  `"pascal"` or `"kebab"` problem, qualifiers and extension kept.
  - `rel`: root-relative POSIX path.
  - `problem`: a `fileProblem` result; `"pascal"` converts to PascalCase,
    anything else to kebab-case.
- `generatedBy(rel, naming)`: the `tool` of the first `naming.generated`
  entry whose `under` pattern holds the file's directory, else `null`.
  - `rel`: root-relative POSIX path.
  - `naming`: the resolved naming settings; `generated` is read.

## Tests

`naming.test.mjs`: name parts, file classes, reserved names, entries
limited by `under` lists and by `at`, directory exceptions, an entry file
reserved only while it exports no component,
every problem kind, conversions, renames and the generated
folder hint.
