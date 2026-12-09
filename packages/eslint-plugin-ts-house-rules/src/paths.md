# paths.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Root-relative POSIX paths
and the small glob dialect every option uses (`roots`, `testedRoots`,
`commentRoots`, `privateDirs`, `under`, `at`, `libLayout.dir`): a pattern is
a list of segments
where `*` matches inside one segment and `**` matches any number of
segments.

## `HousePaths`

Path helpers shared by the rules, the presets and the repo check.

```ts
class HousePaths {
  static posix(filePath: string): string
  static relative(filePath: string, root: string): string
  static outside(rel: string): boolean
  static segments(value: string): string[]
  static nameMatches(name: string, glob: string): boolean
  static prefixLength(segments: string[], patterns: string[], at?: number, index?: number): number
  static within(rel: string, pattern: string): boolean
  static whole(segments: string[], patterns: string[], at?: number, index?: number): boolean
  static matches(rel: string, pattern: string): boolean
}
```

- `posix(filePath)`: the path with the platform separator replaced by `/`.
  - `filePath`: any path.
- `relative(filePath, root)`: the POSIX path of `filePath` relative to `root`;
  a relative `filePath` is resolved against `root` first. Paths outside `root`
  start with `..`.
  - `filePath`: absolute or root-relative path.
  - `root`: the repository root.
- `outside(rel)`: `true` for `..`, `../…` and absolute paths. `..x/y` is a
  name, not a parent, so it is inside.
  - `rel`: a value returned by `relative`.
- `segments(value)`: the non-empty segments of `value`, dropping `.`; `"."`
  and `""` give `[]`.
  - `value`: a path or pattern.
- `nameMatches(name, glob)`: exact comparison, or with `*` matching any run
  of characters except `/` (`sentry.*`).
  - `name`: one path segment or file name.
  - `glob`: the pattern.
- `prefixLength(segments, patterns, at, index)`: how many leading
  `segments` the `patterns` consume, or `-1` when they do not match a
  prefix. `**` tries the shortest match first.
  - `segments`: path segments.
  - `patterns`: pattern segments.
  - `at`: start segment; default `0` (used by the recursion).
  - `index`: start pattern; default `0` (used by the recursion).
- `within(rel, pattern)`: `rel` equals or sits below a path the pattern
  matches, on a segment boundary (`packages-old` is not within `packages`;
  `.` matches everything).
  - `rel`: root-relative path.
  - `pattern`: root-relative pattern.
- `whole(segments, patterns, at, index)`: the `patterns` consume every one
  of the `segments`, none left over. `**` may take any number of segments.
  - `segments`: path segments.
  - `patterns`: pattern segments.
  - `at`: start segment; default `0` (used by the recursion).
  - `index`: start pattern; default `0` (used by the recursion).
- `matches(rel, pattern)`: `rel` is exactly a path the pattern matches, not
  one below it (`src/lib` does not match `src`; `.` matches only the root
  itself). The test behind a reserved entry's `at`.
  - `rel`: root-relative path.
  - `pattern`: root-relative pattern.

None of the methods throws.

## Tests

`paths.test.mjs`: relative and outside paths, segments, name globs, prefix
lengths, `within` with `*`, `**` and `.`, and whole-path matches.
