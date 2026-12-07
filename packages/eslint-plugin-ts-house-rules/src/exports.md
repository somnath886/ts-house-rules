# exports.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Lists what an ESTree
program exports and whether each export is type-only. Ported from
oi-frontend-toolkit `eslint-rules/conventions/exports.mjs` (the class member
helpers stayed behind; they belong to the docs check).

## `HouseExports`

Reads the export statements of a parsed program into `ExportEntry` lists.
Pure: it only walks the nodes it is given.

```ts
class HouseExports {
  static TYPE_DECLARATIONS: Set<string>
  static patternNames(pattern: object | null): string[]
  static specifierName(node: object | null): string | null
  static declared(declaration: object): ExportEntry[]
  static fromDefault(declaration: object): ExportEntry[]
  static of(program: object): ExportEntry[]
  static typeOnly(program: object): boolean
}
```

An `ExportEntry` is `{ name: string | null, local: string | null, typeOnly:
boolean }`: `name` is the exported name (`null` for `export *`), `local` the
local binding when the module declares it.

- `TYPE_DECLARATIONS`: `TSTypeAliasDeclaration`, `TSInterfaceDeclaration`.
- `patternNames(pattern)`: every identifier a binding pattern declares
  (objects, arrays, rest, defaults); `[]` for `null` or other nodes.
  - `pattern`: a binding pattern node, or `null`.
- `specifierName(node)`: an identifier's name or a string literal's value;
  `null` for `null`.
  - `node`: an `Identifier` or a string `Literal`, or `null`.
- `declared(declaration)`: the entries of an exported declaration; variables
  and `declare` forms, types and interfaces are type-only; `[]` for an
  anonymous declaration.
  - `declaration`: the `declaration` of an `ExportNamedDeclaration`.
- `fromDefault(declaration)`: the entry of `export default`: an identifier,
  a named declaration, or `default`.
  - `declaration`: the `declaration` of an `ExportDefaultDeclaration`.
- `of(program)`: every entry in source order.
  - `program`: the `Program` node.
- `typeOnly(program)`: at least one export and all of them type-only.
  - `program`: the `Program` node.

Parameters are ESTree nodes from ESLint or typescript-eslint. None of the
methods throws.

## Tests

`exports.test.mjs`: every export form, default exports, binding patterns,
specifier names, declarations and type-only modules.
