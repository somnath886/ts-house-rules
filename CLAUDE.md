# Working on ts-house-rules

This repo ships house rules for TypeScript + React projects: rules and
skills for coding agents (installed into a project's `.agents/` by the
installer, with links in `.claude/` for Claude Code, or loaded as a Claude
Code plugin) and three npm packages: the installer and two checks. See
`README.md` for what each part does.

## Layout

- `plugins/ts-house-rules/`: the Claude Code plugin.
  - `.claude-plugin/plugin.json`: the manifest (name, version, description).
  - `skills/<name>/SKILL.md`: the skills. **The skills are the product.**
  - `rules/*.md`: the rule files the installer copies into a project's
    `.agents/rules/` (`house-core.md`, `house-security.md`, and the stack
    layers `house-next.md`, `house-vite.md`, `house-shadcn.md`,
    `house-library.md`).
  - No agent definitions and no rule about models, delegation or planning:
    how people work with their agents is theirs to define and change.
  - `scripts/`: the commit-hygiene hook, its doc and its `node:test` test.
    Shelved since 0.6.1: kept here for a later fix round, but neither the
    plugin nor the installer registers or ships it.
- `.claude-plugin/marketplace.json`: the marketplace that lists the plugin.
- `packages/eslint-plugin-ts-house-rules/`: the `house/*` ESLint rules,
  presets, `defineHouseConfig` and `house-repo-check`.
- `packages/docs/`: `house-docs` (`house-docs check` keeps a doc beside every
  source; `house-docs build` renders the docs site).
- `packages/installer/`: the `ts-house-rules` installer (the root
  `package.json` `bin`, so `npx ts-house-rules install` and
  `npx github:somnath886/ts-house-rules install` both run it). It copies
  `rules/` and `skills/` into a project's `.agents/`, links them into
  `.claude/` (`install-claude`), moves an older install out of `.claude/`
  (`install-migrate`), never writes `AGENTS.md` or `CLAUDE.md`, removes
  a commit-hygiene hook an older version installed, and records hashes in
  `.agents/ts-house-rules.json`. A new file under `skills/` ships automatically; a new rule or script needs
  `InstallPlan`. `install-skip`
  holds `--skip` / `--restore`, `install-uninstall` the `uninstall`
  command, and `install-node` the Node check the bin runs first.
- `packages/kits/`: the opt-in source kits the installer copies.
- `packages/release/` (private): the release checks. `release-packages`
  pins one version everywhere and what each published tarball holds;
  `cold-install` installs the packed tarballs into fresh projects.
- The root `package.json` is the published installer. Its `files` list is
  what `npx` unpacks, from npm and from GitHub alike: the installer, the
  kits, and the plugin's rules, skills and manifest. **A new
  folder the installer reads from must be added to `files`**; the
  `release-packages` test fails when a skill, rule or kit file is not
  packed.

A `CLAUDE.md` inside the plugin is never loaded; project guidance for
users goes in the rule templates, and guidance for this repo goes here.

## Writing skills

- **Generic.** No product, company, person, host or dataset names, and no
  dates. Examples use invented names (`NotesApiService`, `UserCard`,
  `PriceFormat`) and invented data (192.0.2.0/24, `*.example`, `+1555…`,
  "Test User N").
- **Stack-aware.** A skill reads the project's `.agents/rules/` first, falls
  back to `../../rules/` from its own folder, and branches on the stack
  (Next, Vite, shadcn, library) where the answer differs. Never assume one
  stack.
- **Any agent.** Do not depend on one agent's tools, variables or folders;
  where a step is specific to one, say which. Never tell an agent to edit
  `AGENTS.md` or `CLAUDE.md`: give the user the line instead.
- **The rules win.** Skills point at the rule section they apply instead of
  restating it at length; when a rule changes, update the skills that cite
  it.
- **Frontmatter**: `name` matches the directory; `description` puts the key
  use case first, stays under 1,000 characters (Claude Code truncates
  `description` + `when_to_use` at 1,536), and says when to use the skill;
  `argument-hint` when it takes arguments; `disable-model-invocation: true`
  for skills that change project setup (`setup`).
- **Ask before** overwriting files, installing packages, running generators
  or growing a baseline. Report what was done and what was not checked.
- Keep rule templates and the packages in step: a rule a template states
  should be one the `house/*` rules, `house-repo-check` or
  `house-docs check` enforce, or one a skill audits.

## Checks

Run these before committing a plugin change:

```sh
claude plugin validate ./plugins/ts-house-rules
claude plugin validate .
node --test plugins/ts-house-rules/scripts/*.test.mjs
npx prettier --check plugins .claude-plugin README.md CLAUDE.md
grep -rniE "<names that must not appear>" plugins README.md CLAUDE.md
```

Then install into a scratch project of each stack the change covers
(`node packages/installer/bin/ts-house-rules.mjs install --dir <scratch>`),
run the changed skill there.

`pnpm check` runs the first four of these and the packages' own gates:
format check, typecheck, the Vitest suites (`pnpm test`), the shelved hook's `node:test`
suite, lint with the repo check, the docs check, and plugin validation.
`pnpm test:cold` (not part of `pnpm check`: it downloads from npm) packs
the two check packages and installs them into fresh projects on the
supported ESLint and TypeScript pairs. CI (`.github/workflows/ci.yml`) runs
`pnpm check` on Node 22 and 24, the plugin and docs suites on ESLint
9.39.5 and 10 with TypeScript 5.9.3 and 6.0.3, and the cold install.

## Versions

One version for everything: the root `package.json`, every
`packages/*/package.json`, `plugins/ts-house-rules/.claude-plugin/plugin.json`
(the installer records it in each project's manifest) and `meta.version` in
the ESLint plugin, with a `## <version>` entry at the top of `CHANGELOG.md`
that lists every user-visible change and every changed default.
`packages/release/src/release-packages.test.mjs` fails while they disagree.
Bump for every released change: patch for wording, minor for a new skill,
rule or option, major when a rule changes what projects must do.
`RELEASING.md` has the publish steps; never publish or tag without the
owner.

## Commits

Stage files by name and review `git diff --cached --name-only` before
committing.
