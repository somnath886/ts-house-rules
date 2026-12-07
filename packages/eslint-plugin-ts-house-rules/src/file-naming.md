# file-naming.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/file-naming`
rule: component files PascalCase, every other file and every directory
kebab-case, with the exceptions the settings name (framework file names,
route directory forms, extra qualifiers).

## Constants

- `fileNaming`: the ESLint rule. It checks every linted file inside the root
  (`HouseScope.inTree`), not only the code roots, so root config files are
  covered too. Messages: `pascal` and `kebab` (with the rename,
  `button.tsx → Button.tsx`), `generated` (the same for a folder a tool
  writes kebab files into, such as shadcn's `components/ui`), `suffix`,
  `case`, `dir`.

```ts
const fileNaming: import("eslint").Rule.RuleModule
```

## `HouseFileCheck`

The checks behind the rule, shared with the repo check.

```ts
class HouseFileCheck {
  static problems(
    rel: string,
    program: object | null,
    settings: object,
  ): { messageId: string; data: object }[]
}
```

- `problems(rel, program, settings)`: the naming problems of one path: a
  `dir` problem listing bad directory segments, then at most one file
  problem.
  - `rel`: root-relative POSIX path.
  - `program`: the parsed program, or `null` to check the name only (a
    `.md`, which is never a component).
  - `settings`: resolved settings.
  - Returns `[]` for a clean name. Never throws.

## Tests

`file-naming.test.mjs`: RuleTester cases for every message, the Next and
shadcn layers, files outside the root and in skipped folders, and the
name-only check.
