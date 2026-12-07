# parser.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Parses files for the repo
check through ESLint's own `Linter`, so the program and comments are the
ones the rules see. TypeScript needs `typescript-eslint` (an optional peer);
JavaScript uses ESLint's default parser.

## `HouseParser`

Turns source text into the ESTree program the rules would see, comments
included, so the repo check can run the rule logic outside ESLint.

```ts
class HouseParser {
  static TS_EXTENSIONS: Set<string>
  static FILES: string[]
  static typescriptParser(): Promise<object | null>
  static create(): Promise<(text: string, filePath: string) => object>
  static config(filePath: string, parser: object | null, capture: object): object[]
  static parse(text: string, filePath: string, parser?: object | null): object
}
```

- `TS_EXTENSIONS`: `.ts`, `.tsx`, `.mts`, `.cts`. `FILES`: the code glob.
- `typescriptParser()`: the `typescript-eslint` parser, or `null` when the
  package is not installed.
- `create()`: a `parse(text, filePath)` bound to that parser.
- `config(filePath, parser, capture)`: the one-object flat config used:
  `commonjs` for `.cjs` and `.cts`, JSX on, the capture rule enabled.
  - `filePath`: the file.
  - `parser`: a parser, or `null` for ESLint's default.
  - `capture`: the rule that stores the program.
- `parse(text, filePath, parser)`: the ESTree `Program` with `comments` (a
  shebang included, as type `Shebang`).
  - `text`: the source.
  - `filePath`: its absolute path; the extension picks JSX and module type.
  - `parser`: default `null`.
  - Throws `Error` "typescript-eslint is required to parse <file>" for
    TypeScript without a parser, or the parser's message on a syntax error.

## Tests

`parser.test.mjs`: loading the parser, TypeScript with JSX, JavaScript with
a shebang, CommonJS, syntax errors and the missing parser.
