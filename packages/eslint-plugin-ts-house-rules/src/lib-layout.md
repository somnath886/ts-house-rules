# lib-layout.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/lib-layout`
rule: the configured lib folder holds only its layer folders, and a layer
imports only the layers it is allowed. The Next preset sets `lib/` with
`server/` (may import server, shared), `client/` (client, shared) and
`shared/` (shared only). It is path based: it reads import paths, not
`"use client"` directives or the module graph.

## Constants

- `libLayout`: the ESLint rule; messages `placement` (a file outside the
  layer folders) and `crossing` (an import into a layer the importer may not
  use). It does nothing while `settings.libLayout` is off.

```ts
const libLayout: import("eslint").Rule.RuleModule
```

## `HouseLibLayout`

The path logic of the rule: where a file sits in the lib folder, whether
it may sit there and whether an import crosses into a refused layer.

```ts
class HouseLibLayout {
  static stem(name: string): string
  static locate(
    rel: string,
    layout: LibLayout,
  ): { layer: string | null; head: string; direct: boolean } | null
  static allowed(head: string, layout: LibLayout): boolean
  static placement(rel: string, layout: LibLayout): { messageId: string; data: object } | null
  static crossing(
    importerRel: string,
    targetRel: string,
    layout: LibLayout,
  ): { messageId: string; data: object } | null
}
```

A `LibLayout` is the resolved `{ dir, layers, allow }`: `dir` a
root-relative pattern (`lib`, `src/lib`), `layers` each layer's importable
layers, `allow` names that may sit directly in `dir` (matched by stem, so
`utils.ts` also allows `utils.md` and `utils.test.ts`; the shadcn preset
allows `utils.ts`).

- `stem(name)`: the part before the first dot.
  - `name`: a file or folder name.
- `locate(rel, layout)`: where a path sits below `dir`: its layer (`null`
  for a direct file or an unknown folder), its first segment and whether it
  is a direct child; `null` outside `dir`.
  - `rel`: root-relative path.
  - `layout`: the resolved layout.
- `allowed(head, layout)`: `head` matches an `allow` entry.
  - `head`: the first segment below `dir`.
  - `layout`: the resolved layout; `allow` is read.
- `placement(rel, layout)`: a `placement` problem for a path below `dir`
  outside every layer and not allowed, else `null`.
  - `rel`: root-relative path.
  - `layout`: the resolved layout.
- `crossing(importerRel, targetRel, layout)`: a `crossing` problem when both
  paths are in layers and the target's layer is not in the importer's list,
  else `null`. Files outside the layers are not checked.
  - `importerRel`: the importing file.
  - `targetRel`: the resolved import target.
  - `layout`: the resolved layout.

None of the methods throws.

## Tests

`lib-layout.test.mjs`: RuleTester cases for allowed and refused imports,
misplaced files, the shadcn allowance, a `src/lib` layout and the switched
off rule, plus each helper.
