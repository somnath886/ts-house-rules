---
name: dependency-upgrade
description: Upgrade dependencies safely — read the changelogs and migration guides, check every related package's peer ranges against the new version, prefer a maintained replacement over a peer override or a fork, apply codemods, rerun every gate (install, typecheck, lint, tests, build, repo and docs checks, browser check for UI), and write down the breaking changes. Use when the user asks to upgrade, bump or update a package or framework (React, Next, Vite, Tailwind, zod, ESLint, TypeScript…), fix peer-dependency warnings, or replace an unmaintained dependency. Argument is the package names and optional target versions. If the project has its own skill for the same task, use that one instead.
argument-hint: "<package[@version] ...>"
---

# Dependency upgrade

**Usage:** `dependency-upgrade <package[@version] ...>`; with no argument,
list outdated packages (`pnpm outdated` / `npm outdated`) and ask which to
upgrade.

Use the project's package manager (from the lockfile). Never mix managers,
never delete the lockfile to "fix" an install.

## 1. Research before changing anything

For each package and its target version:

1. Read the release notes and migration guide between the current and the
   target version (the repository's `CHANGELOG.md` or releases, or the
   docs shipped in `node_modules/<pkg>` after install). List the breaking
   changes that touch this project (grep for the APIs they name).
2. **Peers**: find every installed package that depends on or peers with
   it (`pnpm why <pkg>`, `npm ls <pkg>`), and read each one's
   `peerDependencies` range for the target version
   (`npm view <dependent>@<version> peerDependencies`). Typical families: `react` +
   `react-dom` + `@types/react*`; `next` + `eslint-config-next` +
   `@next/*`; `vite` + `@vitejs/*` + `vitest`; `tailwindcss` +
   `@tailwindcss/*` + `prettier-plugin-tailwindcss`; `eslint` + every
   `eslint-plugin-*` and `typescript-eslint`; `typescript` +
   `typescript-eslint`; `zod` + resolvers (`@hookform/resolvers`).
3. A dependent that does not support the target yet:
   - a newer version of it that does → upgrade it in the same change;
   - none, and it is unmaintained (no release in a year, open issues on the
     new version) → propose a maintained replacement and its migration
     cost;
   - none, but it is maintained → wait, or upgrade the others only.
     Do not reach for `overrides`, `pnpm.peerDependencyRules`,
     `--legacy-peer-deps` or `--force` to silence it; propose it only with
     the user's explicit yes and a note on when to remove it.
4. Present the plan: versions from → to, related packages moving with it,
   breaking changes and the files they touch, codemods to run, and
   anything blocked. Wait for a yes on a major upgrade.

## 2. Upgrade

1. Change versions together for a family, then install.
2. Run the official codemod when one exists (`npx @next/codemod`,
   `npx @tailwindcss/upgrade`, …), then review its diff; codemods miss
   cases and sometimes break formatting.
3. Fix the remaining breaking changes by hand, following the house rules
   (core and stack layers).
4. Update config files the new version changed (flat ESLint config,
   Tailwind CSS-first config, `vite.config`, `next.config`).

## 3. Rerun every gate

Install clean (frozen lockfile in CI mode), typecheck, ESLint, the tests,
a production build, the repo check and the docs check. For UI frameworks
and styling (React, Next, Vite, Tailwind, shadcn), also load the main
routes with `verify-in-browser` and compare screenshots with the previous
version. A gate that was already failing before the upgrade is reported
as such, not hidden.

## 4. Record

- Write the breaking changes that affected the project and how each was
  handled in the PR or commit message (and the changelog for a library).
- If the project's rules or docs mention version-specific APIs, update
  them.

## Report

Packages and versions changed, related packages moved with them, breaking
changes handled, codemods run, any override added (with why and when it
goes), gate results, and what is left (blocked packages and why).
