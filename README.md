# ts-house-rules

House rules for TypeScript + React projects, in three parts that work
together:

- **A Claude Code plugin** (`plugins/ts-house-rules`): rule templates for
  `.claude/rules/`, skills that scaffold, audit and maintain code the house
  way, and a commit-hygiene hook.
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

## Install the plugin

From a local clone:

```text
/plugin marketplace add /path/to/ts-house-rules
/plugin install ts-house-rules@ts-house-rules-market
```

From GitHub:

```text
/plugin marketplace add somnath886/ts-house-rules
/plugin install ts-house-rules@ts-house-rules-market
```

Then, in the project, run `/ts-house-rules:setup`. It detects the stack,
writes `.claude/rules/` from the templates, adds the ESLint presets, a
`house.config.mjs` and the check scripts, and asks before overwriting
anything. Plugins cannot ship always-on rules themselves, so this step is
what makes the rules load in every session.

To try the plugin without installing it:
`claude --plugin-dir ./plugins/ts-house-rules`.

## Skills

Invoke as `/ts-house-rules:<name>`; Claude also picks them up on its own
when a request matches (except `setup`).

| Skill                   | What it does                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `setup`                 | Detects the stack and installs the rules, ESLint presets, `house.config.mjs` and check scripts.            |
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

On every Bash command Claude runs, the plugin's PreToolUse hook:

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

## License

MIT
