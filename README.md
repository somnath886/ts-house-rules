# ts-house-rules

House rules for TypeScript + React projects, in three parts that work
together:

- **Rules, skills and a hook for Claude Code** (`plugins/ts-house-rules`):
  rule files for `.claude/rules/`, skills that scaffold, audit and maintain
  code the house way, and a commit-hygiene hook. The installer
  (`packages/installer`) copies them into a project's `.claude/`.
- **`eslint-plugin-ts-house-rules`** (`packages/eslint-plugin-ts-house-rules`):
  the `house/*` ESLint rules (file naming, private folders, `lib/` layers,
  index files that only re-export, no comments, colocated tests), a preset
  per stack, `defineHouseConfig` for `house.config.mjs`, and the
  `house-repo-check` CLI that walks the whole repo against a baseline.
- **`@ts-house-rules/docs-check`** (`packages/docs-check`): the
  `house-docs-check` CLI, which keeps a sibling `.md` doc for every source
  in one format, with a baseline that only shrinks.

## Stacks

| Stack                | Detected by                                      | Rule layer         |
| -------------------- | ------------------------------------------------ | ------------------ |
| Next.js App Router   | `next` dependency, `next.config.*`               | `house-next.md`    |
| Vite + React         | `vite` dependency, `vite.config.*`               | `house-vite.md`    |
| shadcn/ui + Tailwind | `components.json`                                | `house-shadcn.md`  |
| Library / monorepo   | `pnpm-workspace.yaml`, `workspaces`, `packages/` | `house-library.md` |

Every project gets `house-core.md` (names, functions as class methods, component
size and purity, docs and tests, imports, moving files, commits) and
`house-security.md` (no relayed upstream text, no user values in query strings,
no fetching user URLs, server-side trust boundaries, server-only secrets,
data rendered as text, invented test data). The stack layers add where
code lives: in Next, zod contracts in `lib/shared/api/`, API clients in
`lib/client/api/`, route handlers in `app/api/`; in Vite, contracts beside
the clients in `src/client/contracts/`; with shadcn, `cn` in `lib/utils.ts`
and PascalCase primitives in `components/ui/`.

## Install into a project

The installer copies the rules, the skills and the commit-hygiene hook into
the project's own `.claude/` folder, so they are committed with the code and
load for everyone who clones it. Run it from the project root:

```sh
npx github:somnath886/ts-house-rules install
```

It detects the stacks (and asks you to confirm them), then writes:

| Path in the project                | What                                                        |
| ---------------------------------- | ----------------------------------------------------------- |
| `.claude/rules/house-<name>.md`    | `house-core.md`, `house-security.md` and one file per stack |
| `.claude/skills/<name>/`           | every skill below                                           |
| `.claude/hooks/commit-hygiene.mjs` | the hook script                                             |
| `.claude/settings.json`            | the hook entry, merged in; every other setting is kept      |
| `.claude/ts-house-rules.json`      | the version, the stacks and a hash of every file it wrote   |

The `house-` prefix keeps the shipped rules apart from the project's own: a
project's `conventions.md` or `security.md` is never touched, and where they
disagree the project's file wins.

**Updating** is the same command. The manifest tells the installer which
files it wrote, so a file you have not touched is updated without a
question, a file it no longer ships is removed, and only a file you changed
(or one that was there before the first install) is a conflict. For each
conflict it asks: overwrite, skip, show the diff, overwrite all, skip all,
or quit (nothing is written until every conflict has an answer). A file you
overwrite is first copied to `.claude/ts-house-rules-backup/`; delete that
folder when you no longer need it. A file you skip is remembered and not
asked about again until the shipped version changes. Every shipped skill
defers to a project skill for the same task (a project `new-lib-file` over
`new-module`, a project `verify` over `verify-in-browser`), so keeping your
own skills is safe.

| Flag               | Effect                                                                 |
| ------------------ | ---------------------------------------------------------------------- |
| `--dry-run`        | list what would change and write nothing                               |
| `--stacks <list>`  | `next`, `vite`, `shadcn`, `library`, comma-separated; remembered       |
| `--keep`           | skip every conflict without asking                                     |
| `--overwrite`      | overwrite every conflict without asking, after a backup copy           |
| `--no-hook`        | do not register the commit-hygiene hook (removes it if present)        |
| `--hook`           | register the hook again after `--no-hook` or a removal by hand         |
| `--dir <project>`  | install into another folder (a project root: `package.json` or `.git`) |
| `--with <kits>`    | also copy opt-in source kits: `result`, `api-client` (or `none`)       |
| `--kits-dir <dir>` | the app or package the kits go to; required in a workspace             |

### Optional kits

Source files a project owns once copied, opt-in with `--with`. Later installs
update an untouched copy, report one you changed as a conflict (backed up
before an overwrite), and never delete one, since your code imports it.

| Kit          | What                                                                                                                                                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `result`     | `Result`, `AsyncResult`, `SchemaResult`: ok-or-error values with pattern matching, chaining, an async form, and parsing of the `{ isOk, isError, data \| error }` envelope. Needs `zod`.                                                        |
| `api-client` | `BaseApiService`, `ApiReader` (envelope, JSON, text, binary), `ApiFailure`, `ApiTransport` with `FetchApiTransport` (no dependencies), `AxiosApiTransport` (only when the project uses axios) and `FakeApiTransport` for tests. Needs `result`. |

Where they go:

| Project                  | `result`                                                                       | `api-client`      |
| ------------------------ | ------------------------------------------------------------------------------ | ----------------- |
| Next (server and client) | `lib/shared/result.ts`                                                         | `lib/client/api/` |
| Vite (client only)       | `src/shared/result.ts`                                                         | `src/client/api/` |
| Library                  | `src/result.ts`                                                                | `src/api/`        |
| Workspace (monorepo)     | `--kits-dir apps/web` or `--kits-dir packages/core`, then that folder's layout |

Every file comes with its `.md` and colocated test; the api files import
`result` through the project's alias (`@/lib/shared/result`,
`@/shared/result`) or relatively in a library. The source lives in
`packages/kits/src`.

Without a terminal (CI, or Claude running it), a conflict stops the install
unless `--keep` or `--overwrite` is given. Pin a version with
`github:somnath886/ts-house-rules#<tag or commit>`, or run a clone directly:
`node /path/to/ts-house-rules/packages/installer/bin/ts-house-rules.mjs install`.

Then start a new Claude Code session and run `/setup`: it adds the ESLint
presets, a `house.config.mjs` and the check scripts, and asks before
changing anything.

### As a Claude Code plugin

The same skills also install as a plugin
(`/plugin marketplace add somnath886/ts-house-rules`, then
`/plugin install ts-house-rules@ts-house-rules-market`), invoked as
`/ts-house-rules:<name>`. Plugins cannot ship always-on rules, and a plugin
lives in each user's own Claude config rather than in the repository, so
the installer is the recommended way. Use one or the other: with both, every
skill is listed twice.

## Skills

Invoke as `/<name>` (`/ts-house-rules:<name>` from the plugin); Claude also
picks them up on its own when a request matches (except `setup`).

| Skill                   | What it does                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `setup`                 | Checks the installed rules and stacks, then adds the ESLint presets, `house.config.mjs` and check scripts. |
| `docs-convention`       | Writes, rewrites or audits a source's sibling `.md` in the house docs format.                              |
| `lint-conventions`      | Runs the checks and reads for what they miss; reports every convention violation in a table.               |
| `new-component`         | Scaffolds a React component in the right place with its `.md` and a `react-dom/server` test.               |
| `new-module`            | Creates a non-component file in the right layer as a class with static methods, with doc and test.         |
| `split-component`       | Splits a component over 300 lines into a directory of parts, `utils.ts` and a re-export `index.ts`.        |
| `break-all-text`        | Audits and fixes dynamic text that does not wrap, including clipped content in print/export views.         |
| `new-api-endpoint`      | Adds an endpoint end to end: zod contract, route handler, `ApiService` client method, tests.               |
| `typed-env`             | Adds or audits zod-typed env with a server/client split and no secrets in client bundles.                  |
| `new-shadcn-component`  | Runs the shadcn CLI, renames the files to PascalCase, fixes imports, checks tokens, adds doc and test.     |
| `new-route`             | Adds a Next App Router route (page, layout, loading, error, `_components`) or a Vite router entry.         |
| `write-tests`           | Writes colocated node-environment Vitest tests with invented data, contract and leak tests.                |
| `a11y-audit`            | Audits keyboard, focus, names, roles, 390px overflow and token contrast, in code and in a browser.         |
| `verify-in-browser`     | Drives the dev server with playwright-core: console errors and screenshots at four widths, light and dark. |
| `house-security-review` | Reviews a diff against the security rules, pre-existing issues in touched files included.                  |
| `move-file`             | Moves or renames a file with its `.md`, tests and snapshots, and updates every reference.                  |
| `dependency-upgrade`    | Upgrades packages after checking peers, prefers maintained replacements to overrides, reruns gates.        |

## Commit-hygiene hook

On every Bash command Claude runs, the PreToolUse hook:

- refuses `git add -A`, `git add .` and `git add --all`, asking for named
  paths instead;
- on `git commit`, reads the staged list (`git diff --cached --name-only`,
  plus tracked changes for `commit -a`) and refuses when a file looks like
  a secret (`.env*` except `.env.example` and friends, `*.pem`, `*.key`,
  `credentials*.json`, SSH private keys, an `.npmrc` holding a token) or
  matches a real-data glob, naming every file;
- lets everything else through.

The data globs default to `mocks/**` and `**/*.har`; set your own in
`house.config.mjs`:

```js
export default defineHouseConfig({
  commitHygiene: { blocked: ["mocks/**", "**/*.har", "exports/**"] },
})
```

The hook reads that file as text (the list must be string literals) and
never runs it.

## Packages

See each package's README for its rules, options and baseline workflow:

- `packages/eslint-plugin-ts-house-rules/README.md`
- `packages/docs-check/README.md`
- `packages/installer/README.md`

## License

MIT
