# @ts-house-rules/installer

`ts-house-rules install` copies the ts-house-rules rules, skills and commit-hygiene hook into a
project's own `.claude/` folder, and on later runs updates what it wrote without touching what
the project changed.

```sh
npx github:somnath886/ts-house-rules install [--stacks next,shadcn] [--dry-run] [--keep | --overwrite] [--dir <project>]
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

See the repository README for the full table of files and flags, and `src/*.md` for each
module.
