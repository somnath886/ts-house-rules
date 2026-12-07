# docs-shapes.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). Ported from the
oi-frontend-toolkit docs check; since 0.2.0 it follows `memo` and `forwardRef` wrappers and
reads intersections, `Pick` and `Omit`. The shape of each export, read from an ESTree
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
  static UTILITIES: Set<string>
  static COMPONENT_WRAPPERS: Set<string>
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
  static calleeName(callee: Node): string | null
  static wrapped(init: Node | null, declared?: Declared, seen?: Set<string>): Node | null
  static keysOf(members: Node[]): Map<string, boolean>
  static both(left: boolean | null, right: boolean | null): boolean | null
  static literalKeys(type: Node): string[] | null
  static objectKeys(type: Node | null, declared?: Declared, seen?: Set<string>): Keys | null
  static intersection(type: Node, declared: Declared, seen: Set<string>): Keys | null
  static utility(name: string, args: Node[], declared: Declared, seen: Set<string>): Keys | null
  static reference(name: string, declared: Declared, seen: Set<string>): Keys | null
  static typeKeys(node: Node, declared?: Declared, seen?: Set<string>): Keys | null
  static props(fn: Node, declared: Declared): string[]
  static isMethod(member: Node): boolean
  static memberParams(member: Node): Node | null
  static members(classNode: Node, source: boolean): Map<string, Member>
  static of(program: Program, file: string): Shape[]
  static shape(entry: ExportEntry, declared: Declared, jsx: boolean): Shape
  static block(code: string, parser: Parser): { program: Program } | { error: string }
}
```

`Declared` is the map `declarations` returns; `Keys` is
`{ keys: Map<string, boolean | null>; open: boolean }`.

- `PASCAL`, `JSX`: a component name, and a `.tsx` or `.jsx` file.
- `FUNCTIONS`: the function expression node types.
- `OBJECTS`: the zod object builders (`z.object`, `z.strictObject`, `z.looseObject`).
- `SAME_KEYS`: zod chain methods that keep an object's keys (`strict`, `refine`, `optional`, ...);
  any other method (`extend`, `pick`, `transform`) makes the keys unknown.
- `WRAPPERS`: `Readonly`, `Partial` and `Required`, read through to their object type.
- `UTILITIES`: `Pick` and `Omit`, read by `utility`.
- `COMPONENT_WRAPPERS`: `memo` and `forwardRef` (bare or as `React.memo`), followed by `wrapped`.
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
- `calleeName(callee)`: the called name: an identifier, or the property of a non-computed member
  (`memo` for `React.memo`); else `null`.
  - `callee`: a call's callee.
- `wrapped(init, declared, seen)`: the function behind a wrapper call: the function passed
  first to any call (`memo(function Card() {})`), or, through `COMPONENT_WRAPPERS` only, a
  nested wrapper (`memo(forwardRef(...))`) or a name declared in the same file
  (`memo(CardBase)`, followed to `CardBase`'s function or its own wrapper); `null` otherwise,
  for a name declared elsewhere, and on a cycle.
  - `init`: a `const` initializer, or `null`.
  - `declared`: the `declarations` names are looked up in; default empty.
  - `seen`: the names already followed; default empty.
- `keysOf(members)`: property and method signature names, each mapped to whether it is optional.
  - `members`: interface or type literal members.
- `both(left, right)`: whether a key two intersected parts share is optional: only when it is in
  both; `null` when either side is unknown.
  - `left`: one part's optional mark (`null` for unknown).
  - `right`: the other's.
- `literalKeys(type)`: the names of a string literal or a union of string literals (the second
  argument of `Pick` or `Omit`), or `null` for anything else (`keyof T`, a template).
  - `type`: a type node.
- `objectKeys(type, declared, seen)`: the top-level property names of an object type as
  `{ keys, open }`: `keys` maps each name to whether it is optional (`null` when unknown);
  `open` is `true` when part of the type could not be read, so more names may exist. Reads a
  type literal, `WRAPPERS`, an `intersection`, `Pick` and `Omit` (`utility`), and a local
  interface or type alias (`reference`); `null` for anything else (a union, a type defined in
  another file at the top level).
  - `type`: a type node, or `null`.
  - `declared`: the `declarations` that local names resolve against; default empty.
  - `seen`: the names being resolved, to stop on a cycle; default empty.
- `intersection(type, declared, seen)`: the names of every part an intersection can read, open
  when any part is open or unreadable; `null` when no part can be read.
  - `type`: a `TSIntersectionType`.
  - `declared`: as in `objectKeys`.
  - `seen`: as in `objectKeys`.
- `utility(name, args, declared, seen)`: `Pick<T, K>` gives exactly the names of `K`, with
  `T`'s optional marks when `T` can be read; `Omit<T, K>` gives `T`'s names without `K`, and is
  `null` when `T` cannot be read. `null` when `K` is not string literals.
  - `name`: `Pick` or `Omit`.
  - `args`: the type arguments.
  - `declared`: as in `objectKeys`.
  - `seen`: as in `objectKeys`.
- `reference(name, declared, seen)`: the keys of a local interface or type alias by name, or
  `null` when it is not declared there or is already being resolved.
  - `name`: the referenced type's name.
  - `declared`: as in `objectKeys`.
  - `seen`: as in `objectKeys`.
- `typeKeys(node, declared, seen)`: the keys of an interface (its own body), an object type
  alias (`objectKeys`) or an enum, as `{ keys, open }`; `null` for any other declaration.
  - `node`: a type declaration.
  - `declared`: as in `objectKeys`.
  - `seen`: as in `objectKeys`.
- `props(fn, declared)`: a component's prop names: the first parameter's type read by
  `objectKeys`; when that type is open, the parameter's own names (destructured keys or its
  name) are added; when it cannot be read at all, those names alone.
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
- `shape(entry, declared, jsx)`: `{ name, kind }` with `kind` one of `type` (with `keys` and
  `open`, from `typeKeys`),
  `class` (with `members`), `component` (with `signatures` and `props`; a PascalCase name in a
  `.tsx` or `.jsx` file whose value is a function or a `wrapped` one), `function` (with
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
untyped component and an underscored parameter; `memo` and `forwardRef` followed to a local
function, through `React.memo`, a nested wrapper and a wrapped name, with a cycle, a name from
elsewhere and another call left as consts; intersections, `Pick` and `Omit` of local and
outside types, a non-literal key, a self-reference and a wrapper; props through a closed, an
open and an unreadable intersection; a class's public members, parameter
properties, accessors and typed function fields; parsing declaration-only blocks and reporting
one that does not parse.
