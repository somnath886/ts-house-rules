import { fileNaming } from "./file-naming.mjs"
import { indexReexportsOnly } from "./index-reexports-only.mjs"
import { libLayout } from "./lib-layout.mjs"
import { noComments } from "./no-comments.mjs"
import { noRawHtml } from "./no-raw-html.mjs"
import { HousePresets } from "./presets.mjs"
import { privateImports } from "./private-imports.mjs"
import { HouseSettings } from "./settings.mjs"
import { siblingTest } from "./sibling-test.mjs"

export const housePlugin = {
  meta: { name: "eslint-plugin-ts-house-rules", version: "0.6.0", namespace: "house" },
  rules: {
    "file-naming": fileNaming,
    "index-reexports-only": indexReexportsOnly,
    "lib-layout": libLayout,
    "no-comments": noComments,
    "no-raw-html": noRawHtml,
    "private-imports": privateImports,
    "sibling-test": siblingTest,
  },
  configs: {},
}

Object.assign(housePlugin.configs, HousePresets.build(housePlugin))

export class HousePlugin {
  static configure(config) {
    return HousePresets.fromConfig(housePlugin, HouseSettings.define(config))
  }
}
