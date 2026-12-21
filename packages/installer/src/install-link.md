# install-link.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Refuses the files and folders the
installer would otherwise write through a symlink. `InstallPlan.linkFree` covers the paths below
`.agents/` and `.claude/`; this covers those two folders themselves, the manifest and the ignore files.

## `InstallLink`

Symlink checks that look at the link, never at its target.

```ts
class InstallLink {
  static is(file: string): boolean
  static refuse(file: string, name: string, fix: string): void
}
```

- `is(file)`: whether `file` is a symlink, a dangling one included; `false` when it does not
  exist.
  - `file`: an absolute path. A symlink in a parent folder does not count.
- `refuse(file, name, fix)`: does nothing unless `file` is a symlink.
  - `file`: an absolute path.
  - `name`: how the message names it, such as `.claude`.
  - `fix`: what the user can do instead, the end of the message.
  - Throws `refused (symlink): <name> is a symlink, …` for a symlink.

## Security

A repository can commit a symlink that points anywhere on the machine of whoever runs the
installer, the home folder's `.claude` included. `existsSync` and `writeFileSync` follow it, and
`existsSync` reports a dangling link as a missing file, so neither can be used to decide whether
a write is safe.

## Tests

`install-link.test.mjs`: a missing path, a file, a folder, a link to each and a dangling link;
`refuse` naming the link and the fix, and staying silent otherwise.
