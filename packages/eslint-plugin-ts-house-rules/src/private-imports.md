# private-imports.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/private-imports`
rule: a private folder (a segment matching a `privateFolders` pattern, below
its `under` pattern) belongs to its parent folder, and only files inside
that parent may import it. The Next preset makes `app/**/_*` folders
private, so `app/shop/_components` serves `app/shop/**` only.

## Constants

- `privateImports`: the ESLint rule; message `outside`. It checks static
  imports, `export … from`, `export *`, `import()`, `require` and `vi`/`jest`
  mocks, resolving `@/`-style aliases through the `aliases` setting. It does
  nothing when `privateFolders` is empty.

```ts
const privateImports: import("eslint").Rule.RuleModule
```

## `HousePrivate`

The path logic of the rule: which folder owns a private target and whether
an importer sits inside it.

```ts
class HousePrivate {
  static owner(targetRel: string, settings: object): string | null
  static allowed(
    importerRel: string,
    specifier: string,
    settings: object,
  ): { ok: true } | { ok: false; owner: string; target: string }
}
```

- `owner(targetRel, settings)`: the parent path of the first private folder
  in `targetRel`, or `null` when it crosses none. A folder matches an entry
  when its name matches `pattern` and its parent is within `under` (any
  parent when `under` is unset).
  - `targetRel`: root-relative path of the import target.
  - `settings`: resolved settings.
- `allowed(importerRel, specifier, settings)`: whether the importer may load
  the specifier; a package specifier is always allowed.
  - `importerRel`: root-relative path of the importing file.
  - `specifier`: the import source.
  - `settings`: resolved settings; `aliases` and `privateFolders` are read.

Neither method throws.

## Tests

`private-imports.test.mjs`: RuleTester cases for every import form, nested
and root-level route folders, a `src/app` tree, a custom pattern, the
switched-off rule, and both helpers.
