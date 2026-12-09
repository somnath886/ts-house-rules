# House code conventions

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every `.claude/rules/*.md` not named `house-*`, and
`CLAUDE.md`) override it wherever they disagree: a stricter or looser
rule, a narrower scope (for example no comments only in some folders) or
a named exception. Follow the project's rule, never edit the project's
files to match this one, and never report the difference as a
violation.

The house rules for every file in this repo. The stack layers beside this
file (`house-next.md`, `house-vite.md`, `house-shadcn.md`, `house-library.md`, whichever are present)
add to them and win on their own topic. The `ts-house-rules` skills
(`new-component`, `new-module`, `split-component`, `lint-conventions`, …)
follow these files; when a skill and a rules file disagree, the rules file
wins.

Three checks can enforce them, each owning its part. They apply where the
project has installed them (the `setup` skill): look in `package.json` and
`eslint.config.*` before relying on one. A project may run only some of
them, have turned a rule off or scoped it, or keep a checker of its own
instead.

- **ESLint** (`eslint.config.mjs`, the `house/*` rules of
  `eslint-plugin-ts-house-rules` and its stack presets): names, placement,
  private imports, comments, sibling tests, raw HTML.
- **The repo check** (`house-repo-check`): one walk over the code roots for
  what ESLint does not see (directory names, `.md` names, ignored folders).
  It compares the tree with its naming baseline; a new violation fails, a
  fixed one must leave the baseline. The baseline only shrinks.
- **The docs check** (`house-docs check`, from `@ts-house-rules/docs`):
  every doc rule in §5. Its baseline may only shrink. `house-docs build`
  turns the same docs into a static site and never fails the gate.

The code roots, aliases and project-specific exceptions live in
`house.config.mjs` (`defineHouseConfig`), when the project has one.

**The gate is the project's own.** Run the gate scripts `package.json`
names (`lint`, `typecheck`, `test`, `docs:check`, `check`, …), by those
names, through the project's package manager. Never run a check the
project has not installed, and never fetch one with `npx`.

## 1. Names

- **A file that exports a React component is PascalCase**: `UserCard.tsx`,
  `Button.tsx`, generated UI primitives included. A file that bundles
  several components is PascalCase too.
- **Every other file is kebab-case**: utilities, classes, types, schemas,
  constants and hooks (`use-debounced-value.ts`, never
  `useDebouncedValue.ts`). A `.ts` file is never a component, even with a
  PascalCase export.
- **Every directory is kebab-case**, including one that holds a single
  component (`user-card/UserCard.tsx`). Allowed exceptions are the router
  forms `[param]`, `[...slug]`, `(group)`, `_private`, `@slot` and
  `__snapshots__`.
- **Dots**: only `.test` and `.d` (plus the qualifiers listed in
  `house.config.mjs` `naming.qualifiers`) may sit between the name and the
  extension. By default a test may add one kebab qualifier
  (`parser.edge-cases.test.ts`); `orphanTests` in `house.config.mjs`
  narrows that to the listed qualifiers (`"listed"`) or to none
  (`"exact"`), so read it before naming a test. Config files end in
  `.config.<ext>`.
- **Names a tool requires stay as they are.** The stack layer lists them
  (framework entry files, `vite-env.d.ts`, `next-env.d.ts`, …).
- **`index.ts(x)` only re-exports.** No components, registries or logic in
  an index file; put them in a named file and re-export it.
- A test and a `.md` take their source's name (`UserCard.tsx`,
  `UserCard.md`, `UserCard.test.tsx`).

## 2. Functions and files

- **Every function is a method on a class**, `static` unless the class
  holds live state (a store, a client over an HTTP instance, a stream).
  React components and hooks are plain functions. The only other
  module-scope functions or calls are the ones a framework requires; the
  stack layer lists them.
- **Component files hold components and their prop types only.** Other
  module-level code (constants, helpers, maps) goes in a sibling `utils.ts`
  holding a class with static methods.
- **A component file stays under 300 lines.** Split it with the
  `split-component` skill.
- Types and zod schemas may be exported beside the class that uses them.

## 3. Components and styling

- One styling system, set by the stack layer (Tailwind in the shadcn layer).
  No CSS modules or styled libraries next to it.
- A `style` prop holds only values computed at runtime (a bar's width, a
  measured height, a chart colour). A constant goes in `className`.
- Text that renders data wraps: `break-all` for machine strings (hashes,
  URLs, ids, base64), `wrap-anywhere` for prose, `min-w-0` on flex items
  that hold it (the `break-all-text` skill).
- Interactive elements are reachable and named: native `button`/`a`, a
  visible focus ring, a label for every input (the `a11y-audit` skill).

## 4. Imports

- Across directories, import through the path alias (`@/…`) or the package
  name (`@scope/pkg/subpath`). Relative paths only for the same directory or
  below (`./Row`, `./parts/Cell`).
- `import type` for types.
- Nothing outside a route's directory imports its private `_components`.

## 5. Docs and tests

- **Every source file has a sibling `<name>.md`** in the docs format (the
  `docs-convention` skill). A project with its own docs checker or docs
  rule keeps its format, exported consts included. The house format, used
  otherwise: an H1 of the file name, a `Layer:` paragraph,
  one `## Constants` section with one code block for every exported const,
  then one ``## `Export` `` section per other export holding a description,
  a declaration code block (no bodies; every public method of a class), and
  its parameters, returns and throws; components list `### Props` instead.
  Then `## Security`, `## Suppressions` and `## Tests` where they apply.
- **Every source has a colocated test** (`x.ts` → `x.test.ts`); a
  types-only file needs none. Only shared helpers and fixtures live in
  `tests/`. Component tests render with `react-dom/server` in node; there is
  no jsdom. Browser behaviour is checked in a real browser (the
  `verify-in-browser` skill).
- **No comments in source or tests.** Rationale goes in the `.md`. The only
  exceptions are an `eslint-disable-next-line <rule>` or `@ts-expect-error`,
  each listed as its own item under `## Suppressions` in the sibling `.md`
  (``- `rule` — reason``). `house/*` rules are never suppressed, except
  the ones the project's house config lists as `suppressible` (by default
  only `house/no-raw-html`, with its listed reason). That lock holds in
  every code root: where the project bans comments only in some folders
  (`commentRoots`), plain comments are free elsewhere, but an
  `eslint-disable` that names a `house/*` rule, or no rule at all, is
  still reported there.
- The docs baseline only shrinks: fix a doc, never add to the baseline.

## 6. Moving and renaming files

- Move a file with its `.md`, `.test.*` and `__snapshots__` entries, and
  update every import, `vi.mock` path and doc reference (the `move-file`
  skill).
- macOS file systems are case-insensitive: rename `form.tsx` → `Form.tsx`
  in two steps, through a temporary name:
  `git mv form.tsx form.tmp.tsx && git mv form.tmp.tsx Form.tsx`.
- After fixing a naming violation, remove it from the naming baseline.

## 7. Commits

- Stage files by name. Never `git add -A`, `--all`, `-u` or `--update`
  without a named path, and never `.`, `..`, the repository's own path or
  a bare glob (`git add "*"`); the same for `git stage`. Tracked changes
  under a path (`git add -u <path>`) and a dry run (`-n`) are fine.
- Write git commands literally: `git add <path>` and `git commit`, never a
  program or a subcommand from a variable or a substitution (`$GIT add`,
  `git $SUB`, `… | xargs git`), and a literal repository path (`cd <path>`,
  `git -C <path>`; `$PWD` and `"$(git rev-parse --show-toplevel)"` are
  understood). The hook refuses what it cannot read.
- Stage and commit in two commands unless every staged path is a named
  file: the hook checks what a `git add … && git commit` names (a file by
  its name, also one the same command makes with `touch`, a redirect,
  `tee` or `git mv`) and asks for two calls when it cannot tell what the
  add stages, for example a folder added after another program has run.
- Review `git diff --cached --name-only` before every commit: no secrets
  (`.env*`, keys, credentials), no real-data samples (`mocks/`, `.har`,
  exports). The `ts-house-rules` commit-hygiene hook refuses both; its data
  globs are `commitHygiene.blocked` in `house.config.mjs`.
- Run the gates before committing, as the project's `package.json` scripts
  name them: typecheck, lint, tests, and the repo check and docs check
  where the project has them.
