# @ts-house-rules/installer

`ts-house-rules install` copies the ts-house-rules rules, skills, agents and commit-hygiene hook into a
project's own `.claude/` folder, and on later runs updates what it wrote without touching what
the project changed.

```sh
npx ts-house-rules@<version> install [--stacks next,shadcn] [--skip <names>] [--restore <names>] [--dry-run] [--keep | --overwrite] [--hook | --no-hook] [--apply-ignores] [--with result,api-client] [--kits-dir <dir>] [--dir <project>]
npx ts-house-rules@<version> uninstall [--dry-run] [--dir <project>]
```

The package on npm is the repository root: its `files` list ships this folder (without tests)
with the rules, skills, agents, hook script and kits it copies, so
`npx github:somnath886/ts-house-rules#<tag> install` runs the same files. This folder's own
`package.json` stays private.

Needs Node 18 or later (`engines.node`); on an older Node it prints that and stops before reading
or writing anything. The installed commit-hygiene hook needs the same and says so on every Bash
command when Node is older, without blocking the command.

- Writes `.claude/rules/house-*.md`, `.claude/skills/*`, `.claude/agents/*.md`,
  `.claude/hooks/commit-hygiene.mjs`,
  merges the hook into `.claude/settings.json`, and records every file's hash in
  `.claude/ts-house-rules.json`.
- A file the last install wrote and nobody changed is updated silently; one it no longer ships
  is removed. A file the project changed, or one that was there before, is a conflict: in a
  terminal it asks overwrite, skip, diff, overwrite all, skip all or quit; elsewhere it stops
  unless `--keep` or `--overwrite` is given. Nothing is written until every conflict has an
  answer. An overwritten file is first copied to `.claude/ts-house-rules-backup/<path>`. A
  backup is never overwritten: a second, different copy of the same file gets a numeric suffix
  (`SKILL.md.1`), and no copy is made when the file already equals the shipped text.
- A skipped file is remembered and not asked about again until the shipped version changes.
- `--skip <names>` leaves out skills (by folder name), agents (by file name, `opus-engineer`),
  stack rule layers (`house-next`, `house-vite`, `house-shadcn`, `house-library`) and the
  delegation rule `house-agents`. The names are added to a list the manifest
  remembers and every run prints (`skipped: …`). `house-core` and `house-security` cannot be
  skipped.
- A shipped file you delete after an install is treated as declined: it is not written again,
  the manifest records it, and it is reported once (a dry run keeps listing it). The two
  mandatory rules are always written again, and so is the hook script while the hook is
  registered.
- `--restore <names>` takes names off the skip list and writes declined files again;
  `--restore all` restores everything, and `commit-hygiene` names the hook script.
- After a real install, when installed files are gitignored or ESLint or Prettier would process
  `.claude/`, the last line of output is a one-line `warning:`. `--apply-ignores` adds the
  `.gitignore` negation lines (replacing a rule of that file that excludes the whole folder with
  `/.claude/*`) and the `.claude/` line in `.prettierignore`, and changes nothing when run
  again. It never edits an ESLint config: that ignore stays printed advice.
- `uninstall` deletes the files the manifest lists whose hash still matches, reports and leaves
  the ones you changed and your own files at shipped paths, removes the hook from
  `settings.json` (deleting that file only when the installer created it and nothing else is in
  it), and deletes the manifest. It restores nothing from `.claude/ts-house-rules-backup/` and
  says the folder is there; kit files and the ignore lines stay. `--dry-run` lists it all.
- `--with result,api-client` also copies the opt-in source kits into the project's own source
  (`lib/shared` and `lib/client/api` in Next, `src/shared` and `src/client/api` in Vite, `src/`
  in a library; `--kits-dir <app or package>` in a workspace). The manifest records them, so
  later installs update them like the rules; a dropped kit's files are left in place.
- It installs only into a project root, a folder with a `package.json` or a `.git`; it refuses
  the home folder and the filesystem root.
- The commit-hygiene hook is opt-out: `--no-hook` removes it from `.claude/settings.json`, and a
  hook removed by hand stays removed; `--hook` adds it back. A changed `timeout` is kept, and it
  is not added to `settings.json` when `settings.local.json` already registers it.

See the repository README for the full table of files and flags, and, in the repository,
`packages/installer/src/*.md` for each module.
