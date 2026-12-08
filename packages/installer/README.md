# @ts-house-rules/installer

`ts-house-rules install` copies the ts-house-rules rules, skills and commit-hygiene hook into a
project's own `.claude/` folder, and on later runs updates what it wrote without touching what
the project changed.

```sh
npx github:somnath886/ts-house-rules install [--stacks next,shadcn] [--dry-run] [--keep | --overwrite] [--hook | --no-hook] [--with result,api-client] [--kits-dir <dir>] [--dir <project>]
```

- Writes `.claude/rules/house-*.md`, `.claude/skills/*`, `.claude/hooks/commit-hygiene.mjs`,
  merges the hook into `.claude/settings.json`, and records every file's hash in
  `.claude/ts-house-rules.json`.
- A file the last install wrote and nobody changed is updated silently; one it no longer ships
  is removed. A file the project changed, or one that was there before, is a conflict: in a
  terminal it asks overwrite, skip, diff, overwrite all, skip all or quit; elsewhere it stops
  unless `--keep` or `--overwrite` is given. Nothing is written until every conflict has an
  answer. An overwritten file is first copied to `.claude/ts-house-rules-backup/<path>`.
- A skipped file is remembered and not asked about again until the shipped version changes.
- `--with result,api-client` also copies the opt-in source kits into the project's own source
  (`lib/shared` and `lib/client/api` in Next, `src/shared` and `src/client/api` in Vite, `src/`
  in a library; `--kits-dir <app or package>` in a workspace). The manifest records them, so
  later installs update them like the rules; a dropped kit's files are left in place.
- It installs only into a project root, a folder with a `package.json` or a `.git`; it refuses
  the home folder and the filesystem root.
- The commit-hygiene hook is opt-out: `--no-hook` removes it from `.claude/settings.json`, and a
  hook removed by hand stays removed; `--hook` adds it back. A changed `timeout` is kept, and it
  is not added to `settings.json` when `settings.local.json` already registers it.

See the repository README for the full table of files and flags, and `src/*.md` for each
module.
