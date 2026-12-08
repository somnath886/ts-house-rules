# install-kits.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). The opt-in source kits: what they are,
where each stack keeps them, and how a kit file's text is adapted to the project. A kit is code
the project owns once copied (`packages/kits/src` in this repository); later installs update an
untouched copy, report a changed one as a conflict, and never delete one.

| Kit          | Files                                                                                                                                                          | Needs    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `result`     | `result.ts` (`Result`, `AsyncResult`, `SchemaResult`)                                                                                                          | `zod`    |
| `api-client` | `api/` (`BaseApiService`, `ApiReader`, `ApiFailure`, `ApiTransport`, `FetchApiTransport`, `FakeApiTransport`; `AxiosApiTransport` when the project uses axios) | `result` |

Each file comes with its `.md` and colocated `.test.ts`.

| Layout    | When                                     | `result`      | `api-client`      |
| --------- | ---------------------------------------- | ------------- | ----------------- |
| `next`    | a `next` dependency or a `next.config.*` | `lib/shared/` | `lib/client/api/` |
| `vite`    | a `vite` dependency or a `vite.config.*` | `src/shared/` | `src/client/api/` |
| `library` | anything else (a package, a library)     | `src/`        | `src/api/`        |

A Next app with its code in `src/` (an `src/app` and no `app/`) gets `src/lib/`. In a workspace
the layout is read from the `--kits-dir` folder (an app or a package), which is required there.

## `InstallKits`

Parses the kit list, finds the layout and builds the files to copy.

```ts
class InstallKits {
  static ALL: ["result", "api-client"]
  static REQUIRES: Record<string, string[]>
  static RESULT_IMPORT: 'from "../result"'
  static AXIOS_FILE: RegExp
  static normalize(text: string): string
  static parse(text: string): string[]
  static withRequired(names: string[]): string[]
  static normalizeDir(dir: string | null | undefined): string
  static isWorkspace(root: string): boolean
  static layout(root: string, kitsDir: string | null): Layout
  static kitOf(file: string): "result" | "api-client"
  static walk(dir: string): string[]
  static files(sourceDir: string): string[]
  static target(layout: Layout, file: string): string
  static rewrite(layout: Layout, file: string, text: string): string
  static usesAxios(root: string, layout: Layout): boolean
  static sources(
    sourceDir: string,
    kits: string[],
    layout: Layout,
    { axios }: { axios: boolean },
  ): Map<string, string>
  static allowedPaths(sourceDir: string, layout: Layout): Set<string>
  static missingDependencies(root: string, layout: Layout, kits: string[]): string[]
}
```

`Layout` is `{ kind: "next" | "vite" | "library"; dir: string; shared: string; client: string;
resultImport: string }`: the kits folder from the project root, the folders `result` and the
`api-client` kit go to, and the import specifier of `result` for the api files.

- `ALL`: the kits, in install order.
- `REQUIRES`: what each kit needs: `api-client` needs `result`.
- `RESULT_IMPORT`: the one specifier the api files use for `result` in the kit source; `rewrite`
  replaces it.
- `AXIOS_FILE`: the axios transport, copied only to a project that uses axios.
- `normalize(text)`: the text with what formatters change removed: all whitespace, `;`, a comma
  before a closing `)`, `]`, `}` or `>`, single quotes turned into double, and the parentheses
  around a lone arrow parameter. Kit files are compared this way, so a project whose Prettier
  differs (trailing commas, semicolons, quotes, line width, arrow parentheses) sees no false
  conflict after formatting a kit file. A real edit still differs. An edit that only changes
  whitespace inside a string would read as unchanged, which is why kit updates always keep a
  backup.
  - `text`: a file's text.
- `parse(text)`: the kits named in a comma or space separated list, with the kits they require,
  in `ALL` order; `none` or an empty list gives `[]`.
  - `text`: the `--with` value.
  - Throws on an unknown kit.
- `withRequired(names)`: `names` with the kits they require, in `ALL` order.
  - `names`: kit names.
- `normalizeDir(dir)`: the folder as a `/`-separated path from the project root; `""` for the
  root itself or no folder.
  - `dir`: the `--kits-dir` value, or the recorded one.
  - Throws for an absolute folder or one with a `..` segment.
- `isWorkspace(root)`: whether `pnpm-workspace.yaml` lists packages or `package.json` has a
  non-empty `workspaces`.
  - `root`: the project root.
- `layout(root, kitsDir)`: the layout of the kits folder (see the table).
  - `root`: the project root.
  - `kitsDir`: the folder; `null` or `""` means the root.
  - Throws in a workspace without a folder, or for a folder that does not exist.
- `kitOf(file)`: the kit a source file belongs to: `api/` files are `api-client`, the rest
  `result`.
  - `file`: a path in the kits source.
- `walk(dir)`: every file under `dir`, recursively.
  - `dir`: an absolute folder.
- `files(sourceDir)`: the kit files in the source: `result.*` and everything under `api/`.
  - `sourceDir`: the kits source.
- `target(layout, file)`: where a kit file goes, from the project root.
  - `layout`: from `layout`.
  - `file`: a path in the kits source.
- `rewrite(layout, file, text)`: an `api/` file's text with `RESULT_IMPORT` replaced by the
  layout's specifier (`@/lib/shared/result` in Next, `@/shared/result` in Vite, unchanged in a
  library); other files unchanged.
  - `layout`: from `layout`.
  - `file`: a path in the kits source.
  - `text`: the file's text.
- `usesAxios(root, layout)`: whether the kits folder's `package.json` or the root's depends on
  axios.
  - `root`: the project root.
  - `layout`: from `layout`.
- `sources(sourceDir, kits, layout, { axios })`: the files to copy, keyed by their path from the
  project root, rewritten for the layout.
  - `sourceDir`: the kits source.
  - `kits`: from `parse` or the manifest.
  - `layout`: from `layout`.
  - `axios`: whether to include the axios transport.
- `allowedPaths(sourceDir, layout)`: every path any kit file can go to in this layout. A kit file
  recorded in the manifest is acted on only when it is one of these.
  - `sourceDir`: the kits source.
  - `layout`: from `layout`.
- `missingDependencies(root, layout, kits)`: the packages the chosen kits import and the project
  does not depend on (`zod`); the installer reports them and installs nothing.
  - `root`: the project root.
  - `layout`: from `layout`.
  - `kits`: the chosen kits.

## Security

Writes nothing itself. Every path it produces is the layout's folder plus a kit file name, from
a folder that `normalizeDir` keeps inside the project; `InstallPlan` checks each path against
`allowedPaths` and refuses any that passes a symlink.

## Tests

`install-kits.test.mjs`: `normalize` equating formatter variants but not real edits; parsing
with required kits and `none`; an unknown kit; folder
normalization; the Next, Next-in-`src`, Vite and library layouts; a workspace that needs
`--kits-dir`; the copied files and the rewritten import; the axios transport only with axios;
`result` alone; relative imports in a library; `files` and `allowedPaths`; the zod check; the
small helpers.
