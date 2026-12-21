# house-commit-check.mjs

Layer: `eslint-plugin-ts-house-rules` command line, Node only. The `bin`
entry: a shebang and one call to `HouseCommitCheckCli.main` with the process
arguments, whose result becomes the exit code. It sits outside the
package's code roots because the shebang it needs counts as a comment.
