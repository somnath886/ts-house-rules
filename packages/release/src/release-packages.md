# release-packages.mjs

Layer: `@ts-house-rules/release` `src/` (Node only; runs `npm pack` and `tar`). What the
repository publishes and how to check it before a release: one version everywhere, a manifest
npm will accept, and a tarball that holds what the package needs and nothing else.

Three packages are published. `ts-house-rules` is the repository root: its `files` list ships
the installer (`packages/installer/bin` and `src`, tests left out) with the folders it copies
from, so `npx ts-house-rules install` and `npx github:<owner>/ts-house-rules install` unpack the
same files. The other two are `eslint-plugin-ts-house-rules` and `@ts-house-rules/docs-check`,
each packed from its own folder.

## `ReleasePackages`

The published packages and their checks.

```ts
class ReleasePackages {
  static ROOT: string
  static TESTS: RegExp
  static FORBIDDEN: RegExp[]
  static PUBLISHED: PackageSpec[]
  static VERSIONED: string[]
  static PLUGIN_META: string
  static CHANGELOG: string
  static versions(root?: string): Map<string, string | null>
  static manifest(spec: PackageSpec, root?: string): Manifest
  static tarball(pkg: Manifest): string
  static npm(spec: PackageSpec, args: string[], root?: string): string
  static packed(spec: PackageSpec, root?: string): string[]
  static pack(spec: PackageSpec, out: string, root?: string): string
  static unpack(tarball: string, out: string): string
  static targets(pkg: Manifest): string[]
  static manifestProblems(spec: PackageSpec, pkg: Manifest): string[]
  static fileProblems(spec: PackageSpec, pkg: Manifest, files: string[]): string[]
  static problems(spec: PackageSpec, root?: string): string[]
}
```

`PackageSpec` is `{ name, dir, required, only, payload }`; `Manifest` is a parsed
`package.json`.

- `ROOT`: the repository root, three folders above this file.
- `TESTS`: matches a test file name (`*.test.mjs`, `*.test.ts` and the like).
- `FORBIDDEN`: what no tarball may hold outside its payload: `node_modules`, ESLint, house and
  Vitest configs, baselines, pnpm files, `tsconfig*.json` and dotfiles.
- `PUBLISHED`: the installer, the ESLint plugin and the docs check, in that order. `dir` is the
  folder `npm publish` runs in, `required` the files that must be packed, `only` the layout
  every packed file must match, and `payload` the files a package ships as data, which may be
  tests or dotfiles (the kit sources and the plugin manifest the installer reads).
- `VERSIONED`: every `package.json` and the plugin manifest; they record the same version.
- `PLUGIN_META`: the ESLint plugin source whose `meta.version` repeats it.
- `CHANGELOG`: the changelog; its first `## <version>` heading is the current version.
- `versions(root)`: the version each of those files records, by path; `null` where a source or
  the changelog names none.
  - `root`: the repository root; default `ROOT`.
- `manifest(spec, root)`: the package's parsed `package.json`.
  - `spec`: an entry of `PUBLISHED`.
  - `root`: the repository root; default `ROOT`.
- `tarball(pkg)`: the file name `npm pack` gives the package (`scope-name-1.2.3.tgz`).
  - `pkg`: a manifest with `name` and `version`.
- `npm(spec, args, root)`: runs `npm pack --json --ignore-scripts` with more arguments in the
  package's folder and returns its output.
  - `spec`: an entry of `PUBLISHED`.
  - `args`: extra arguments (`--dry-run`, `--pack-destination <dir>`).
  - `root`: the repository root; default `ROOT`.
  - Throws when npm fails.
- `packed(spec, root)`: the sorted paths `npm pack --dry-run` would put in the tarball; nothing
  is written.
  - `spec`: an entry of `PUBLISHED`.
  - `root`: the repository root; default `ROOT`.
- `pack(spec, out, root)`: writes the tarball and returns its path.
  - `spec`: an entry of `PUBLISHED`.
  - `out`: the folder to write into; created when missing.
  - `root`: the repository root; default `ROOT`.
- `unpack(tarball, out)`: extracts a tarball and returns the `package` folder inside.
  - `tarball`: the path `pack` returned.
  - `out`: the folder to extract into; created when missing.
- `targets(pkg)`: every file `bin`, `exports` and `main` point at, without the leading `./`,
  sorted and without repeats.
  - `pkg`: a manifest.
- `manifestProblems(spec, pkg)`: what npm readiness lacks, one line each: a wrong name,
  `private: true`, no `publishConfig.access: "public"`, no `license`, `repository.url`,
  `engines.node` or `files`, or nothing to run or import.
  - `spec`: an entry of `PUBLISHED`.
  - `pkg`: its manifest.
- `fileProblems(spec, pkg, files)`: one line per problem in a packed list: `missing <file>` for
  a required file or a `targets` file that is not packed, `unexpected <file>` for one outside
  `only`, and `test <file>` or `forbidden <file>` for one that is not payload.
  - `spec`: an entry of `PUBLISHED`.
  - `pkg`: its manifest.
  - `files`: the paths from `packed`.
- `problems(spec, root)`: `manifestProblems` and `fileProblems` for the package as it is on
  disk; empty when it is ready to publish.
  - `spec`: an entry of `PUBLISHED`.
  - `root`: the repository root; default `ROOT`.

## Tests

`release-packages.test.mjs`: one version in every manifest, the plugin meta and the changelog;
tarball names and targets; manifest and file problems on invented lists; each real package
packed with no problem, no test, no config and no `node_modules`; every tracked skill, rule and
kit file present in the installer tarball; and an install from the packed, extracted installer
that writes exactly the files an install from the repository writes (rules, skills, hook,
settings, manifest and both kits).
