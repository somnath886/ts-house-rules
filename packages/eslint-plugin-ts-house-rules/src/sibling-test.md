# sibling-test.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/sibling-test`
rule: every source in the tested roots has a colocated test named
`<base><testExtension>`, unless every export is type-only.

## Constants

- `siblingTest`: the ESLint rule; message `missingTest` with the expected
  name (`src/a.test.{ts,tsx,mjs}`). Only the configured `testExtensions`
  count, so a test your runner never runs does not satisfy it.

```ts
const siblingTest: import("eslint").Rule.RuleModule
```

## `HouseSiblingTest`

The file logic of the rule: the test name to suggest and whether a sibling
test exists. Reads the file system to check existence only.

```ts
class HouseSiblingTest {
  static expected(filePath: string, root: string, settings: object): string
  static hasTest(filePath: string, settings: object): boolean
}
```

- `expected(filePath, root, settings)`: the root-relative test name to
  create, listing every allowed extension in braces when there are several.
  - `filePath`: the source.
  - `root`: the repository root.
  - `settings`: resolved settings.
- `hasTest(filePath, settings)`: one of the sibling test paths exists.
  - `filePath`: the source.
  - `settings`: resolved settings; `testExtensions` is read.

Neither method throws.

## Tests

`sibling-test.test.mjs`: tested, untested, type-only, mixed, barrel and
side-effect modules, roots outside `testedRoots`, unrunnable test
extensions and a single-extension message.
