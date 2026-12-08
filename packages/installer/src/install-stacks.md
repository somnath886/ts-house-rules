# install-stacks.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Decides which stack rule files a project
gets: from a `--stacks` list, or by reading the project's `package.json` files and config files.

## `InstallStacks`

Parses and detects the stack layers. `core` and `security` are not stacks; every project gets
them.

```ts
class InstallStacks {
  static ALL: ["next", "vite", "shadcn", "library"]
  static parse(text: string): Stack[]
  static ordered(stacks: string[]): Stack[]
  static readJson(file: string): unknown | null
  static childFolders(root: string, folder: string): string[]
  static packageFolders(root: string): string[]
  static dependsOn(pkg: unknown | null, name: string): boolean
  static hasFile(folder: string, pattern: RegExp): boolean
  static listsPackages(yaml: string): boolean
  static declaresWorkspaces(pkg: unknown | null): boolean
  static detect(root: string): Stack[]
}
```

`Stack` is one of `ALL`.

- `ALL`: every stack, in the order lists are written.
- `parse(text)`: the stacks named in `text`, lower-cased, in `ALL` order.
  - `text`: names separated by commas or spaces.
  - Throws `unknown stack: …` on a name outside `ALL`.
- `ordered(stacks)`: `stacks` filtered to `ALL`, in `ALL` order.
  - `stacks`: any list of names.
- `readJson(file)`: the parsed file, or `null` when it is missing or not JSON.
  - `file`: an absolute path.
- `childFolders(root, folder)`: the folders directly inside `root/folder`; `[]` when it is
  missing.
  - `root`: the project root.
  - `folder`: a folder name, such as `apps`.
- `packageFolders(root)`: the root, then every folder in `apps/` and `packages/`.
  - `root`: the project root.
- `dependsOn(pkg, name)`: whether `name` is in the package's `dependencies`,
  `devDependencies` or `peerDependencies`.
  - `pkg`: a parsed `package.json`, or `null`.
  - `name`: a package name.
- `hasFile(folder, pattern)`: whether a file name in `folder` matches `pattern`.
  - `folder`: an absolute folder; a missing one gives `false`.
  - `pattern`: tested against each name.
- `listsPackages(yaml)`: whether a `pnpm-workspace.yaml` has a top-level `packages` key with at
  least one entry, as a block list (`- apps/*`) or a flow list (`["apps/*"]`). Line based, no
  YAML library; comments and blank lines are skipped.
  - `yaml`: the file's text.
- `declaresWorkspaces(pkg)`: whether a `package.json` has a non-empty `workspaces` array, or a
  `workspaces.packages` array.
  - `pkg`: the parsed root `package.json`, or `null`.
- `detect(root)`: the stacks found, looking at the root and every folder in `apps/` and
  `packages/`:
  - `next`: a `next` dependency or a `next.config.*` file;
  - `vite`: a `vite.config.*` in a package that does not depend on `next`, or a `vite`
    dependency when there is no `next`;
  - `shadcn`: a `components.json`;
  - `library`: a `pnpm-workspace.yaml` that lists packages (`listsPackages`), a root
    `workspaces` field that lists any (`declaresWorkspaces`), or a `packages/*/package.json`.
    Since pnpm 10 a `pnpm-workspace.yaml` often holds only settings
    (`ignoredBuiltDependencies`, `onlyBuiltDependencies`) in a single app; that is not a
    workspace.
  - `root`: the project root.

## Tests

`install-stacks.test.mjs`: parsing and an unknown name; an empty folder; Next with shadcn; Next
from a config file; Vite, and Vite beside Next; a workspace with a Vite app; a library from
`packages/` or `workspaces`; a settings-only `pnpm-workspace.yaml`, an empty `packages` and an
empty `workspaces` ignored; block and flow `packages` lists; a `workspaces` object; an unreadable
`package.json`.
