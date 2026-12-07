# baseline.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The baseline ratchet of
the repo check: a JSON array of violation lines that may only shrink.

## `HouseBaseline`

Reads, compares and rewrites the baseline file. The stored lines only
shrink unless growing is asked for explicitly.

```ts
class HouseBaseline {
  static FILE: string
  static read(file: string): string[]
  static compare(actual: string[], baseline: string[]): { added: string[]; fixed: string[] }
  static next(actual: string[], baseline: string[], allowGrow: boolean): string[]
  static write(file: string, lines: string[]): void
}
```

- `FILE`: `house-baseline.json`, the default name in the repository root.
- `read(file)`: the baseline lines; `[]` when the file does not exist.
  - `file`: absolute path.
  - Throws `SyntaxError` on invalid JSON and `TypeError` "<file>: a baseline
    is a JSON array of strings" on another shape.
- `compare(actual, baseline)`: `added` lines (new violations, which fail)
  and `fixed` lines (in the baseline but gone, which must be removed).
  - `actual`: the current violations.
  - `baseline`: the stored lines.
- `next(actual, baseline, allowGrow)`: the baseline to write: the stored
  lines still present (shrink only), or every current line, sorted and
  unique, when `allowGrow` is set.
  - `actual`: the current violations.
  - `baseline`: the stored lines.
  - `allowGrow`: when true, new lines are kept too.
- `write(file, lines)`: writes the lines as indented JSON with a trailing
  newline.
  - `file`: absolute path.
  - `lines`: the baseline lines, written in the order given.

## Tests

`baseline.test.mjs`: missing and malformed files, comparison, shrink-only
and growing updates, and the written format.
