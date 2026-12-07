# imports.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Resolves import
specifiers to root-relative paths and visits every import form, for
`private-imports` and `lib-layout`.

## `HouseImports`

Turns import specifiers into root-relative paths and builds the ESLint
visitors that hand every literal specifier to a check.

```ts
class HouseImports {
  static MOCKS: Set<string>
  static MOCK_OBJECTS: Set<string>
  static RELATIVE: RegExp
  static target(
    specifier: string,
    importerRel: string,
    aliases: Record<string, string>,
  ): string | null
  static callSource(node: object): object | null
  static literal(source: object | null): string | null
  static visitors(check: (node: object, specifier: string) => void): Record<string, Function>
}
```

- `MOCKS`: `mock`, `doMock`, `unmock`. `MOCK_OBJECTS`: `vi`, `jest`.
- `RELATIVE`: `.`, `..`, `./…` or `../…`.
- `target(specifier, importerRel, aliases)`: the root-relative path an
  aliased or relative specifier points at; `null` for a package name or a
  non-string.
  - `specifier`: the import source.
  - `importerRel`: the importing file, root-relative.
  - `aliases`: prefix → root-relative folder (`{ "@/": "src" }`); the longest
    matching prefix wins.
- `callSource(node)`: the first argument of `require(…)` or a `vi`/`jest`
  mock call, else `null`.
  - `node`: a `CallExpression`.
- `literal(source)`: a string literal's value, else `null`.
  - `source`: a node, or `null`.
- `visitors(check)`: ESLint visitors for imports, `export … from`,
  `export *`, `import()`, `require` and mock calls; `check` gets each node
  with a literal specifier.

None of the methods throws.

## Tests

`imports.test.mjs`: alias and relative resolution, call sources, literals
and the visitor set.
