# ts-house-rules.mjs

Layer: `@ts-house-rules/installer` command line, Node only. The `bin` entry: a shebang, the
Node version check (`InstallNode.problem`, printed to standard error with exit code `1`), then
`InstallCli.run` with the process arguments, whose result becomes the exit code. The command line
is loaded with a dynamic `import()` after the check, and the file uses no top-level `await`, so a
Node too old to load `src/cli.mjs` still prints the message instead of a syntax or module error.
It sits outside the package's code root because the shebang it needs counts as a comment.
