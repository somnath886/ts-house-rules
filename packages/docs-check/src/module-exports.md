# module-exports.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Reads an ESTree
`Program` (espree, Babel or typescript-eslint) and lists what the module exports, which exports
are type-only, and the public methods of exported classes. Ported from the oi-frontend-toolkit
`eslint-rules/conventions/exports.mjs` (`ConventionsExports`), so "export" means the same thing
to the docs check as to the lint rules that share it.

## `ModuleExports`

Enumerates a module's exports and its exported classes' public methods. Pure; never throws,
and unknown node types contribute nothing.

```ts
class ModuleExports {
  static TYPE_DECLARATIONS: Set<string>
  static FUNCTION_VALUES: Set<string>
  static patternNames(pattern: Node | null): string[]
  static specifierName(node: Node | null): string | null
  static declared(declaration: Node): Entry[]
  static of(program: Program): Entry[]
  static typeOnly(program: Program): boolean
  static classNamed(program: Program, name: string): ClassNode | null
  static memberName(member: Node): string | null
  static isMethod(member: Node): boolean
  static publicMethods(classNode: ClassNode): string[]
  static classes(program: Program): { name: string; node: ClassNode }[]
}
```

`Entry` is `{ name: string | null; local: string | null; typeOnly: boolean }`; `ClassNode` is a
`ClassDeclaration` or `ClassExpression`.

- `TYPE_DECLARATIONS`: `TSTypeAliasDeclaration` and `TSInterfaceDeclaration`.
- `FUNCTION_VALUES`: `ArrowFunctionExpression` and `FunctionExpression`.
- `patternNames(pattern)`: the binding identifiers of a declarator pattern (object, array, rest
  and default patterns), in order.
  - `pattern`: a binding pattern, or `null` (gives `[]`).
- `specifierName(node)`: the name of an `Identifier` or string `Literal` specifier.
  - `node`: an export specifier's `local` or `exported`, or `null` (gives `null`).
- `declared(declaration)`: the entries of `export <declaration>`. Type aliases, interfaces and
  `declare` declarations are type-only.
  - `declaration`: the declaration inside an `ExportNamedDeclaration`.
- `of(program)`: one entry per exported name, in source order. `export default` uses the local
  name when there is one, else `default`; `export * from` gives `name: null` (nothing to
  document by name); `export * as ns from` gives `ns`; `export type` and `export { type X }`
  are type-only; `local` is the in-module binding, or `null` for a re-export.
  - `program`: the parsed module.
- `typeOnly(program)`: at least one export and every export is type-only.
  - `program`: the parsed module.
- `classNamed(program, name)`: the top-level class with that local name, exported or not: a
  class declaration, or a class expression a top-level `const`, `let` or `var` binds directly
  (`export const C = class {}`).
  - `program`: the parsed module.
  - `name`: the local name.
  - Returns `null` when there is none, or when the class sits inside a pattern or expression.
- `memberName(member)`: an identifier or literal key.
  - `member`: a class member.
  - Returns `null` for `#private` and non-literal computed keys.
- `isMethod(member)`: a method or accessor other than the constructor (abstract methods too), or
  a property whose initializer is an arrow or function expression. Other fields,
  declared-only properties and static blocks are not methods.
  - `member`: a class member.
- `publicMethods(classNode)`: the unique `isMethod` names, minus `#private` and TS `private` or
  `protected` members.
  - `classNode`: a class declaration or expression.
- `classes(program)`: the exported classes by exported name, `export { Local as Alias }`
  included.
  - `program`: the parsed module.

## Tests

`module-exports.test.mjs` parses TypeScript with the typescript-eslint parser and checks every
export form, default exports, binding patterns, specifier names, type-only modules, class
expressions bound to exported names, function-valued class properties and member names.
