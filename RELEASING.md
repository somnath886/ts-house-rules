# Releasing

Three packages are published to npm from this repository, all at the repository's version:

| Package                        | Published from                          | What it is                           |
| ------------------------------ | --------------------------------------- | ------------------------------------ |
| `eslint-plugin-ts-house-rules` | `packages/eslint-plugin-ts-house-rules` | the `house/*` rules and repo check   |
| `@ts-house-rules/docs-check`   | `packages/docs-check`                   | `house-docs-check`                   |
| `ts-house-rules`               | the repository root                     | the installer, with what it installs |

The root's `files` list limits the installer tarball to `packages/installer` (no tests),
`packages/kits/src`, and the plugin's rules, skills, hook script and manifest. Nothing else in
the workspace is published; `packages/installer`, `packages/kits` and `packages/release` stay
`private`.

Nothing here runs in CI: there is no publish step and no npm token in the repository.

## Once, before the first publish

1. **The npm scope.** `@ts-house-rules/docs-check` needs the npm organisation `ts-house-rules`
   to exist and your account to be able to publish to it. Create it at
   <https://www.npmjs.com/org/create> (the free plan allows public packages), or check that you
   own it: `npm org ls ts-house-rules` after logging in.
2. **The unscoped names.** `npm view eslint-plugin-ts-house-rules` and `npm view ts-house-rules`
   must each answer `404` (free) or show a package you own. If `ts-house-rules` is taken by
   someone else, do not publish the installer: set `"private": true` back in the root
   `package.json`, keep the `npx github:…` form, and remove the `npx ts-house-rules` lines from
   the READMEs.
3. **Two-factor authentication** on the npm account; `npm publish` asks for a one-time code.

## Every release

1. Set the version everywhere it is recorded: the root `package.json`, every
   `packages/*/package.json`, `plugins/ts-house-rules/.claude-plugin/plugin.json`, `meta.version`
   in `packages/eslint-plugin-ts-house-rules/src/plugin.mjs`, and a new `## <version>` entry at
   the top of `CHANGELOG.md`. Three tests name the version and must be updated with it:
   `packages/eslint-plugin-ts-house-rules/src/plugin.test.mjs`,
   `packages/release/src/release-packages.test.mjs` (which fails while any of the files above
   disagrees) and `packages/release/src/cold-install.test.mjs`.
2. Check, on a clean tree:

   ```sh
   pnpm install --frozen-lockfile
   pnpm check
   pnpm test:cold
   ```

   `pnpm test:cold` packs the two check packages and installs the tarballs into fresh projects
   (ESLint 10.16.0 + TypeScript 6.0.3, ESLint 9.39.5 + TypeScript 5.9.3) with an empty pnpm
   store; it downloads from the npm registry.

3. Commit, and wait for CI to pass on `main`.
4. Look at what will be published:

   ```sh
   (cd packages/eslint-plugin-ts-house-rules && npm pack --dry-run)
   (cd packages/docs-check && npm pack --dry-run)
   npm pack --dry-run
   ```

   Do not use `npm publish --dry-run` to inspect the contents: it contacts the registry, and
   it ignores `private`, so it reports a tarball for a package that must never be published.
   `npm pack --dry-run` lists the same files and stays on this machine.

5. Publish, in this order (the installer's `setup` skill tells projects to install the other
   two, so they go first):

   ```sh
   npm login
   (cd packages/eslint-plugin-ts-house-rules && npm publish)
   (cd packages/docs-check && npm publish)
   npm publish
   ```

   Use `npm publish`, not `pnpm publish -r`. Each manifest sets
   `publishConfig.access: "public"`, so the scoped package needs no `--access` flag. A version
   can never be published twice: if one of the three fails, fix it and publish that one alone,
   or bump the patch version of all three.

6. Tag and push:

   ```sh
   git tag v0.5.0
   git push origin main v0.5.0
   ```

## After publishing

In an empty folder outside any project:

```sh
npm view eslint-plugin-ts-house-rules@0.5.0 version repository.url
npm view @ts-house-rules/docs-check@0.5.0 version peerDependencies
npm view ts-house-rules@0.5.0 version bin

mkdir sample && cd sample && git init && npm init -y
npx ts-house-rules@0.5.0 install --stacks next --dry-run
pnpm add -D --save-exact eslint@10.16.0 typescript@6.0.3 typescript-eslint@8.75.0 eslint-plugin-ts-house-rules@0.5.0 @ts-house-rules/docs-check@0.5.0
pnpm exec house-repo-check --help
pnpm exec house-docs-check --help
```

Each `npm view` must show the version and this repository's URL, the dry run must list the rule
and skill files, and the install must print no peer dependency warning. The three tool versions
are pinned to a pair the peer ranges cover (`eslint ^9.39.0 || ^10.0.0`, `typescript >=5.9.3
<6.1.0`, `typescript-eslint ^8.69.0`); unpinned, `pnpm add` takes whatever is newest, and a
TypeScript outside the range makes the check fail for a reason that is not the release. Raise
the pins when the peer ranges are raised. Then update the
projects that still use the git-dependency form to the npm versions.
