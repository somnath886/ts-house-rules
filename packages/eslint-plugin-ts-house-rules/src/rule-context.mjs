import { HousePaths } from "./paths.mjs"
import { HouseScope } from "./scope.mjs"
import { HouseSettings } from "./settings.mjs"

export class HouseRuleContext {
  static OPTIONS_SCHEMA = [
    {
      type: "object",
      properties: Object.fromEntries(
        HouseSettings.KEYS.map((key) => [key, key === "root" ? { type: "string" } : {}]),
      ),
      additionalProperties: false,
    },
  ]

  static settings(context) {
    const shared = context.settings && context.settings.house ? context.settings.house : {}
    return HouseSettings.resolve({
      layers: shared.layers ?? {},
      config: shared.config ?? {},
      options: context.options[0] ?? {},
    })
  }

  static root(context, settings = HouseRuleContext.settings(context)) {
    return typeof settings.root === "string" ? settings.root : context.cwd
  }

  static file(context) {
    const settings = HouseRuleContext.settings(context)
    const root = HouseRuleContext.root(context, settings)
    const filename = context.physicalFilename
    const rel = HousePaths.relative(filename, root)
    return { settings, root, filename, rel, inTree: HouseScope.inTree(rel, settings) }
  }
}
