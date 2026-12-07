# docs-shapes.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Ported unchanged from
the oi-frontend-toolkit docs check. The shape of each export, read from an ESTree
program (the typescript-eslint parser, through `DocsExports.parse`): what kind of export it is,
and the names the format rules compare: a class's public members and method parameters, a
function's or component's parameters, a component's props, the top-level property names of a
type or a zod object schema. The same readers run on a doc's code block, so the source and the
doc are compared by name, never by type text.

## `DocsShapes`

Reads export shapes from a source program and declarations from a doc's code block. Pure; only
`block` catches parser errors, and nothing else throws on a parsed program.

```ts
class DocsShapes {
  static PASCAL: RegExp
  static JSX: RegExp
  static FUNCTIONS: Set<string>
  static OBJECTS: Set<string>
  static SAME_KEYS: Set<string>
  static WRAPPERS: Set<string>
  static TYPES: Set<string>
  static unwrap(node: Node): Node | null
  static declarations(program: Program): Map<string, { node: Node; init: Node | null }[]>
  static root(node: Node): string | null
  static bare(node: Node): Node
  static isSchema(name: string, init: Node | null): boolean
  static schemaKeys(init: Node): Set<string> | null
  static param(node: Node): Param
  static params(fn: Node): Param[]
  static render(params: Param[]): string
  static paramNames(params: Param[]): string[]
  static signatures(callables: Node[]): Param[][]
  static callable(entry: { node: Node; init: Node | null }): Node | null
  static wrapped(init: Node | null): Node | null
  static literal(type: Node | null): Node[] | null
  static keysOf(members: Node[]): Map<string, boolean>
  static typeKeys(node: Node): Map<string, boolean> | null
  static propKeys(type: Node | null, declared: Map<string, unknown[]>): string[] | null
  static props(fn: Node, declared: Map<string, unknown[]>): string[]
  static isMethod(member: Node): boolean
  static memberParams(member: Node): Node | null
  static members(classNode: Node, source: boolean): Map<string, Member>
  static of(program: Program, file: string): Shape[]
  static shape(entry: ExportEntry, declared: Map<string, unknown[]>, jsx: boolean): Shape
  static block(code: string, parser: Parser): { program: Program } | { error: string }
}
```

- `PASCAL`, `JSX`: a component name, and a `.tsx` or `.jsx` file.
- `FUNCTIONS`: the function expression node types.
- `OBJECTS`: the zod object builders (`z.object`, `z.strictObject`, `z.looseObject`).
- `SAME_KEYS`: zod chain methods that keep an object's keys (`strict`, `refine`, `optional`, ...);
  any other method (`extend`, `pick`, `transform`) makes the keys unknown.
- `WRAPPERS`: `Readonly`, `Partial` and `Required`, read through to their object type.
- `TYPES`: the type declaration node types (interface, type alias, enum, namespace).
- `unwrap(node)`: the declaration inside an `export` statement, else the node.
  - `node`: a top-level statement.
- `declarations(program)`: every top-level name with its declaring nodes, in order (overloads
  give several), each `{ node, init }`; a destructured `const` gives each name with no `init`.
  - `program`: a source or a code block program.
- `root(node)`: the identifier a call or member chain starts from (`z` for `z.object(...).strict()`),
  through `as` and `satisfies`.
  - `node`: an expression.
- `bare(node)`: the expression inside any `as` and `satisfies`.
  - `node`: an expression.
- `isSchema(name, init)`: a call whose chain starts from `z`, or any call when the name ends in
  `Schema`.
  - `name`: the exported name.
  - `init`: its initializer, or `null`.
- `schemaKeys(init)`: the keys of a `z.object`-like call reached through `SAME_KEYS` methods, or
  `null` when they cannot be read (a spread, a computed key, another builder).
  - `init`: the schema's initializer.
- `param(node)`: one parameter as `{ name, keys, optional, rest }`: a destructured object gives
  its sorted property names in `keys` and no `name`; a default value makes it optional; a single
  leading underscore is dropped (`_root` reads as `root`); a parameter property reads as its
  parameter.
  - `node`: a parameter node.
- `params(fn)`: the parameters of a function, method value, function type or method signature,
  without a `this` parameter.
  - `fn`: a function-like node.
- `render(params)`: the parameters as text for messages and comparison, such as
  `(plan, { a, b }?, ...rest)`.
  - `params`: from `params`.
- `paramNames(params)`: the names a doc must describe: each name, or each key of a destructured
  parameter.
  - `params`: from `params`.
- `signatures(callables)`: the parameter lists of a name; when bodiless overloads sit beside an
  implementation, the overloads only.
  - `callables`: the function-like nodes of one name.
- `callable(entry)`: the function-like node of a declaration: a function, a function or arrow
  initializer, or a `const` typed with a function type; else `null`.
  - `entry`: one item from `declarations`.
- `wrapped(init)`: the function passed first to a call such as `memo(function Card() {})`, or
  `null`.
  - `init`: a `const` initializer.
- `literal(type)`: the members of an object type literal, read through `WRAPPERS`, or `null`.
  - `type`: a type node, or `null`.
- `keysOf(members)`: property and method signature names, each mapped to whether it is optional.
  - `members`: interface or type literal members.
- `typeKeys(node)`: the top-level names of an interface, an object type alias or an enum, or
  `null` for any other type (a union, a mapped or a referenced type).
  - `node`: a type declaration.
- `propKeys(type, declared)`: a props type's names: a literal, an intersection of resolvable
  parts, or a local interface or type alias; `null` when any part is defined elsewhere.
  - `type`: the first parameter's type annotation.
  - `declared`: the source's `declarations`.
- `props(fn, declared)`: a component's prop names, from `propKeys`, falling back to the
  destructured names or the parameter's own name.
  - `fn`: the component function.
  - `declared`: the source's `declarations`.
- `isMethod(member)`: `ModuleExports.isMethod`.
  - `member`: a class member.
- `memberParams(member)`: the function-like node of a method, of a field typed with a function
  type, or of an untyped field holding a function; `null` for a field typed otherwise (a
  `transport: Transport = (request) => ...` is a field).
  - `member`: a class member.
- `members(classNode, source)`: the public members by name, each `{ name, method, signatures }`.
  Private, protected and `#private` members are left out; accessors are fields; a constructor
  counts only when it has parameters, and its public parameter properties are fields.
  - `classNode`: a class declaration or expression.
  - `source`: `true` for the source, where only `isMethod` members are methods; `false` for a
    code block, where any member with a function signature is.
- `of(program, file)`: one `Shape` per named export (default and `export *` left out), from
  `shape`.
  - `program`: the source program.
  - `file`: the source path; a `.tsx` or `.jsx` file makes PascalCase functions components.
- `shape(entry, declared, jsx)`: `{ name, kind }` with `kind` one of `type` (with `keys`),
  `class` (with `members`), `component` (with `signatures` and `props`), `function` (with
  `signatures`), `schema` (with `keys`), `const`, or `other` for a re-export or anything else.
  - `entry`: one `ModuleExports.of` entry.
  - `declared`: the source's `declarations`.
  - `jsx`: whether the file is `.tsx` or `.jsx`.
- `block(code, parser)`: a code block parsed as TypeScript; on a syntax error it retries with
  `declare` before each top-level `class`, `function`, `const` and `let`, then as TSX.
  - `code`: the code block's text.
  - `parser`: `DocsExports.parser()`.
  - Returns `{ program }`, or `{ error }` with the first parser message.

## Tests

`docs-shapes.test.mjs`: the kind of every export form (consts, a destructured const, an arrow
function, zod schemas with readable and unreadable keys and `satisfies`, a function with a rest
parameter, a class, an interface, a wrapped object type, a union, an enum, a re-export);
overloads; components with a props type, a rest prop, a `memo` wrapper and an intersection, an
untyped component and an underscored parameter; a class's public members, parameter
properties, accessors and typed function fields; parsing declaration-only blocks and reporting
one that does not parse.
