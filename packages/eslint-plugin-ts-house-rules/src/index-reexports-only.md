# index-reexports-only.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The
`house/index-reexports-only` rule: an `index` source holds only imports and
re-exports (type re-exports included). Code, registries and components live
in a named file that the index re-exports.

## Constants

- `indexReexportsOnly`: the ESLint rule; message `index`. Tests and
  declaration files named `index` are left alone.

```ts
const indexReexportsOnly: import("eslint").Rule.RuleModule
```

## `HouseIndexCheck`

Decides which files the rule covers and whether a program passes; the
rule and the repo check share it.

```ts
class HouseIndexCheck {
  static applies(rel: string): boolean
  static ok(rel: string, program: object): boolean
}
```

- `applies(rel)`: the base name is `index` and the file is a source (not a
  test or `.d.ts`).
  - `rel`: root-relative path.
- `ok(rel, program)`: `true` when the rule does not apply or the program is
  a pure re-export (`HouseModuleKind.isPureReexport`).
  - `rel`: root-relative path.
  - `program`: the parsed program.

Neither method throws.

## Tests

`index-reexports-only.test.mjs`: pure and impure index files in every
extension, tests, declarations and files outside the root.
