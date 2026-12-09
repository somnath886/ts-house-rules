# presets.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The flat-config presets
and the settings layer each contributes. Every preset runs the base rules
and adds its own; spreading several composes their layers in a fixed order
(`base`, `library`, `next`, `vite`, `shadcn`).

## `HousePresets`

The preset data and the builders that turn it into flat configs. Every
method is pure apart from the `TypeError` for an unknown preset name.

```ts
class HousePresets {
  static CODE_FILES: string[]
  static NEXT_STEMS: string[]
  static NEXT_FILES: string[]
  static NEXT_DIRS: string[]
  static LAYERS: Record<string, object>
  static RULES: Record<string, string[]>
  static OVERRIDES: Record<string, object[]>
  static NAMES: string[]
  static check(name: string): string
  static layersFor(names?: string[]): Record<string, object>
  static rulesFor(name: string): string[]
  static overrides(name: string): object[]
  static preset(plugin: object, name: string): object[]
  static build(plugin: object): Record<string, object[]>
  static fromConfig(plugin: object, config: object): object[]
}
```

Static data:

- `CODE_FILES`: `**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`.
- `NEXT_STEMS`: the App Router file names (`page`, `layout`, `route`,
  `loading`, `error`, `not-found`, `global-error`, `template`, `default`,
  metadata files and the rest), exempt from component case under `**/app`.
- `NEXT_FILES`: the file names Next and its tooling fix: `proxy.*`,
  `middleware.*`, `instrumentation.*`, `instrumentation-client.*`,
  `next-env.d.ts`, `sentry.*`.
- `NEXT_DIRS`: regex sources for the App Router folder forms: `[param]`,
  `(group)`, `_private`, `@slot`.

  The three `NEXT_*` lists are what the `next` layer adds to
  `naming.reserved` and `naming.dirPatterns`. A house config that replaces
  those lists (`naming.replace`) restates them from here with its own
  `under` and `at`.

- `LAYERS`:
  - `base`: nothing beyond the core defaults (`src` as code and tested root).
  - `library`: roots `packages`, tested `packages/*/src`.
  - `next`: roots `app`, `components`, `lib`, `hooks`, `src`; tested `lib`,
    `hooks`, `src/lib`, `src/hooks`; skips `.next`, `out`; alias `@/` → root;
    `NEXT_STEMS` under `**/app`; `NEXT_FILES` reserved anywhere; the
    `NEXT_DIRS` directories; `_*` folders under `**/app` private; `lib/` layered into
    `server`, `client`, `shared`.
  - `vite`: root `src`, tested `src/lib`, `src/hooks`; alias `@/` → `src`;
    `main.tsx`, `main.ts`, `main.jsx` and `main.js` reserved as entry files
    (only while they export no component) and `vite-env.d.ts` reserved; no
    lib layout.
  - `shadcn`: root `components`; `**/components/ui` marked as written by the
    shadcn CLI (rename hint); `utils.ts` allowed directly in the lib folder.
- `RULES`: the rules each preset adds; `base` is `file-naming`,
  `index-reexports-only`, `no-comments`, `no-raw-html`, `sibling-test`; `next` adds
  `private-imports` and `lib-layout`; `vite` adds `private-imports`.
- `OVERRIDES`: extra flat-config objects a preset appends; `shadcn` turns
  `house/no-raw-html` off under `**/components/ui/**` (the generated chart
  primitive injects static CSS with `dangerouslySetInnerHTML`).
- `NAMES`: the preset names.

Methods:

- `check(name)`: returns `name`.
  - `name`: a preset name.
  - Throws `TypeError` "house: unknown preset "<name>" (expected one of …)".
- `layersFor(names)`: `base` plus each named layer, for
  `HouseSettings.resolve`.
  - `names`: preset names; default `[]`. Throws like `check`.
- `rulesFor(name)`: the base rules plus the preset's own.
  - `name`: a preset name; `base` gives the base rules alone.
- `overrides(name)`: the preset's `OVERRIDES`, each named
  `house/<name>/override-<n>`.
  - `name`: a preset name.
  - Returns `[]` for a preset without overrides.
- `preset(plugin, name)`: the preset as a flat config array: one object
  with `files`, the plugin under `house`, the settings layers and every rule
  at `error`, followed by its `overrides`.
  - `plugin`: the plugin object to register.
  - `name`: a preset name. Throws like `check`.
- `build(plugin)`: every preset by name, plus `recommended` (= `base`).
  - `plugin`: the plugin object to register.
- `fromConfig(plugin, config)`: `base`, each preset in `config.presets`, and
  a `house/config` object carrying the config as `settings.house.config`.
  - `plugin`: the plugin object to register.
  - `config`: a house config. Throws like `check`.

## Tests

`presets.test.mjs`: names, layers, rule lists, the built configs, the
shadcn raw-HTML override, each
preset linted end to end through `Linter` (base, Next, Vite, shadcn,
library, composed), the exported Next lists, and a house config that
tightens the Next naming and checks a tracked `coverage` folder. Messages
are compared sorted, because their order for one position depends on the
parser version.
