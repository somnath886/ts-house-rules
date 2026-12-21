# @ts-house-rules/installer

`ts-house-rules install` copies the ts-house-rules rules and skills into a project's own
`.agents/` folder, links them into `.claude/` for Claude Code, and on later runs updates what it wrote without touching what the project
changed.

```sh
npx ts-house-rules@<version> install [--stacks next,shadcn] [--skip <names>] [--restore <names>] [--dry-run] [--keep | --overwrite] [--apply-ignores] [--with result,api-client] [--kits-dir <dir>] [--dir <project>]
npx ts-house-rules@<version> uninstall [--dry-run] [--dir <project>]
```

The package on npm is the repository root: its `files` list ships this folder (without tests)
with the rules, skills and kits it copies, so
`npx github:somnath886/ts-house-rules#<tag> install` runs the same files. This folder's own
`package.json` stays private.

Needs Node 18 or later (`engines.node`); on an older Node it prints that and stops before reading
or writing anything.

- Writes `.agents/rules/house-*.md` and `.agents/skills/*`, and records
  every file's hash in `.agents/ts-house-rules.json`.
- Puts a relative link to each rule and skill in `.claude/` (a copy where the system refuses
  links), unless the project has its own there.
- Never writes `AGENTS.md` or `CLAUDE.md`; it prints the line other agents need to find the rules.
- Moves an install from before 1.0.0 out of `.claude/`, keeping your edits.
- A file the last install wrote and nobody changed is updated silently; one it no longer ships
  is removed. A file the project changed, or one that was there before, is a conflict: in a
  terminal it asks overwrite, skip, diff, overwrite all, skip all or quit; elsewhere it stops
  unless `--keep` or `--overwrite` is given. Nothing is written until every conflict has an
  answer. An overwritten file is first copied to `.agents/ts-house-rules-backup/<path>`. A
  backup is never overwritten: a second, different copy of the same file gets a numeric suffix
  (`SKILL.md.1`), and no copy is made when the file already equals the shipped text.
- A skipped file is remembered and not asked about again until the shipped version changes.
- `--skip <names>` leaves out skills (by folder name) and stack rule layers (`house-next`,
  `house-vite`, `house-shadcn`, `house-library`). The names are added to a list the manifest
  remembers and every run prints (`skipped: …`). `house-core` and `house-security` cannot be
  skipped.
- A shipped file you delete after an install is treated as declined: it is not written again,
  the manifest records it, and it is reported once (a dry run keeps listing it). The two
  mandatory rules are always written again.
- `--restore <names>` takes names off the skip list and writes declined files again;
  `--restore all` restores everything.
- After a real install, when installed files are gitignored or ESLint or Prettier would process
  `.agents/`, the last line of output is a one-line `warning:`. `--apply-ignores` adds the
  `.gitignore` negation lines (replacing a rule of that file that excludes the whole folder with
  `/.agents/*`) and the `.agents/` line in `.prettierignore`, and changes nothing when run
  again. It never edits an ESLint config: that ignore stays printed advice.
- `uninstall` deletes the files the manifest lists whose hash still matches, reports and leaves
  the ones you changed and your own files at shipped paths, removes the hook an older install
  registered from `settings.json` (deleting that file only when the installer created it and
  nothing else is in it), and deletes the links and the manifest. It restores nothing from `.agents/ts-house-rules-backup/` and
  says the folder is there; kit files and the ignore lines stay. `--dry-run` lists it all.
- `--with result,api-client` also copies the opt-in source kits into the project's own source
  (`lib/shared` and `lib/client/api` in Next, `src/shared` and `src/client/api` in Vite, `src/`
  in a library; `--kits-dir <app or package>` in a workspace). The manifest records them, so
  later installs update them like the rules; a dropped kit's files are left in place.
- It installs only into a project root, a folder with a `package.json` or a `.git`; it refuses
  the home folder and the filesystem root.
- It never writes through a symlink. A symlinked `.agents` or `.claude` folder (unless `.claude` links to
  `.agents`) or manifest stops an install, a
  dry run and an uninstall; with `--apply-ignores`, so does a symlinked `.gitignore` or
  `.prettierignore` that needs a change. A `--dir` below the working folder that passes a symlink
  is refused with the real path, which you can pass instead. A symlink further down in `.agents/` is reported
  (`refused (symlink)`) and left while the rest is installed.
- The commit-hygiene hook is shelved: no install copies `.claude/hooks/commit-hygiene.mjs` or
  writes to `.claude/settings.json`. An install over an older one deletes the hook script when it
  is unchanged (a changed one, or one the project kept, is left and reported), removes only the
  hook's own entry from `settings.json`, matched by its exact command (deleting a
  `settings.json` the installer created that held only the hook), forgets it in the manifest,
  and says in one line that the hook was removed and why. It does this once: later installs
  never touch a hook the project registers itself. A command that only mentions the script, a
  `settings.local.json`, or a symlinked or unparsable `settings.json` that names the hook is
  reported, never edited. `--no-hook` is accepted and does nothing; `--hook` prints a warning and is ignored.

See the repository README for the full table of files and flags, and, in the repository,
`packages/installer/src/*.md` for each module.
