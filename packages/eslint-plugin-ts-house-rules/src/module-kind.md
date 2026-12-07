# module-kind.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Decides whether a module
is a React component module (its name is then PascalCase) and whether it
only re-exports (the index rule).

## `HouseModuleKind`

Classifies a parsed module for the naming and index rules, from its file
extension and its export statements only.

```ts
class HouseModuleKind {
  static PASCAL: RegExp
  static JSX_EXTENSIONS: Set<string>
  static componentExports(program: object): string[]
  static isComponentModule(fileName: string, program: object): boolean
  static isPureReexport(program: object): boolean
}
```

- `PASCAL`: `^[A-Z][A-Za-z0-9]*$`.
- `JSX_EXTENSIONS`: `.tsx`, `.jsx`; a `.ts` or `.js` file is never a
  component module.
- `componentExports(program)`: the PascalCase names among value exports (a
  named default export counts by its local name).
  - `program`: the ESTree program.
- `isComponentModule(fileName, program)`: a JSX file with a PascalCase value
  export or any default export.
  - `fileName`: the file's path or name.
  - `program`: its ESTree program.
- `isPureReexport(program)`: every statement is an import, `export … from`,
  `export *`, a local `export { … }`, or `export default <identifier>`.
  - `program`: the ESTree program.

None of the methods throws.

## Tests

`module-kind.test.mjs`: component candidates, the component decision per
extension, and pure and impure re-export modules.
