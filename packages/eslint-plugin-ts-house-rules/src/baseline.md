# baseline.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The baseline ratchet of
the repo check: a JSON array of violation lines that may only shrink.
Comments are kept as one count per file (`comment <path> x<count>`), so
moving a comment inside a file is neither a new violation nor a fixed one;
every other violation is kept as the line the check reports.

The count is all the baseline knows about a file's comments. Removing one
comment and adding another in the same file leaves the count where it was,
so the swap is invisible to the repo check: that is the accepted cost of
not failing every time an edit moves a line. `house/no-comments` still
reports every comment in the editor and in `eslint`, new or old.

## `HouseBaseline`

Reads, compares and rewrites the baseline file. The stored lines only
shrink unless growing is asked for explicitly.

```ts
class HouseBaseline {
  static FILE: string
  static COMMENT_COUNT: RegExp
  static COMMENT_LINE: RegExp
  static read(file: string): string[]
  static split(lines: string[]): {
    plain: string[]
    comments: Map<string, { count: number; lines: number[] }>
  }
  static entry(file: string, count: number): string
  static order(left: string, right: string): number
  static compare(actual: string[], baseline: string[]): { added: string[]; fixed: string[] }
  static next(actual: string[], baseline: string[], allowGrow: boolean): string[]
  static write(file: string, lines: string[]): void
}
```

- `FILE`: `house-baseline.json`, the default name in the repository root.
- `COMMENT_COUNT`: a stored comment entry, `comment <path> x<count>`.
- `COMMENT_LINE`: one comment at a line, `comment <path>:<line>`: what the
  repo check reports, and what a baseline written before comments were
  counted holds.
- `read(file)`: the baseline lines; `[]` when the file does not exist.
  - `file`: absolute path.
  - Throws `SyntaxError` on invalid JSON and `TypeError` "<file>: a baseline
    is a JSON array of strings" on another shape.
- `split(lines)`: the lines apart from comments, without repeats, and the
  comments as a count per file. A `COMMENT_COUNT` line adds its count, a
  `COMMENT_LINE` line adds one and its line number, so an old line-keyed
  baseline reads as counts.
  - `lines`: violation lines or baseline lines.
- `entry(file, count)`: the stored form, `comment <file> x<count>`.
  - `file`: root-relative path.
  - `count`: the number of comments.
- `order(left, right)`: the sort order of reported lines: text order,
  except that two `comment <path>:<line>` lines of one file go by line
  number, so line 9 comes before line 10.
  - `left`, `right`: violation lines.
- `compare(actual, baseline)`: `added` (new violations, which fail; sorted
  with `order`) and `fixed` (in the baseline but gone, which must be
  removed; sorted), with the line numbers inside one entry in numeric
  order whatever order the lines arrive in.
  Other lines are compared one by one. A file with more comments than the
  baseline allows is added: each `comment <path>:<line>` when the baseline
  allows none, else one line naming the count, the lines and the allowed
  count (`comment src/a.ts x3 (lines 1, 4, 9; the baseline allows 2)`),
  since the new comment cannot be told from the old ones. A file with fewer
  is fixed: `comment <path> x<allowed> (now <count>)`.
  - `actual`: the current violations.
  - `baseline`: the stored lines.
- `next(actual, baseline, allowGrow)`: the baseline to write, sorted: the
  stored lines still present and, per file, the smaller of the stored and
  the current comment count (shrink only); or every current line and count
  when `allowGrow` is set. Comments are always written as counts, which is
  how a line-keyed baseline is migrated by the next `--update-baseline`.
  - `actual`: the current violations.
  - `baseline`: the stored lines.
  - `allowGrow`: when true, new lines and higher counts are kept too.
- `write(file, lines)`: writes the lines as indented JSON with a trailing
  newline.
  - `file`: absolute path.
  - `lines`: the baseline lines, written in the order given.

## Tests

`baseline.test.mjs`: missing and malformed files, comparison, shrink-only
and growing updates, comments split into counts, comment lines listed in
numeric order, a moved comment, two comments swapped inside one file going
unseen, more and fewer comments than allowed, an old line-keyed baseline read and migrated,
and the written format.
