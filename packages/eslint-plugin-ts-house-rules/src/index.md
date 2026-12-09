# index.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The package entry; it only
re-exports.

- `default`, `housePlugin`, `HousePlugin` from `plugin.mjs`.
- `HousePresets` from `presets.mjs`.
- `HouseSettings`, `defineHouseConfig` from `settings.mjs`.
- `HouseRepoCheck` from `repo-check.mjs`.
- `HouseBaseline` from `baseline.mjs`.
- `HouseRepoCheckCli` from `cli.mjs`.

## Tests

`index.test.mjs`: the export list and the default export.
