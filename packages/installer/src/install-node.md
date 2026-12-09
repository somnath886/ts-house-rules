# install-node.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only, no imports). Says whether the running Node
is new enough for the installer. It is written in syntax every Node that can load an ES module
understands, so `bin/ts-house-rules.mjs` can import it and print a clear message before it loads
the rest of the command line, which an older Node could fail to load.

## `InstallNode`

The Node version check.

```ts
class InstallNode {
  static MIN: number
  static problem(version: string): string | null
}
```

- `MIN`: the oldest Node major the installer supports, `18`: the first long-term-support line
  with every API the installer uses (the newest is `node:readline/promises`, added in Node 17).
  `package.json` `engines.node` says the same.
- `problem(version)`: the message to print and stop on, or `null` when the major version is
  `MIN` or newer. The message names the minimum and the running version and says nothing was
  read or written.
  - `version`: `process.versions.node`; a value that is not a version counts as too old.

## Tests

`install-node.test.mjs`: the minimum, a newer Node and the running Node accepted; an older and an
unreadable version refused with the message. `cli.test.mjs` runs the bin under a pretended older
Node and checks that it stops before writing.
