# @ts-house-rules/release

Release checks for this repository. Private: it is never published.

- `src/release-packages.mjs`: the three packages that are published (`ts-house-rules`,
  `eslint-plugin-ts-house-rules`, `@ts-house-rules/docs`), what each tarball must and must
  not hold, and the one version every manifest records. Its test packs each package
  (`npm pack --dry-run`), and installs from the packed installer and from the repository into
  two sample projects to show they write the same files.
- `src/cold-install.mjs`: packs the two check packages and installs the tarballs into fresh
  projects with an empty pnpm store, then runs ESLint through `HousePlugin.configure`,
  `house-repo-check` and `house-docs check` on a three-file sample, clean and with one planted
  file, then `house-docs build` and the check again.

```sh
pnpm test:cold                                   # both cells, in a temporary folder it removes
node packages/release/src/cold-install.mjs --out <new folder outside the repository> [--cell eslint10-ts6]
```

`cold-install` downloads from the npm registry, so it is not part of `pnpm check`; CI runs it
as its own job. See `RELEASING.md` at the repository root for the publish steps.
