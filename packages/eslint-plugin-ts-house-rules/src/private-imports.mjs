import { HouseImports } from "./imports.mjs"
import { HousePaths } from "./paths.mjs"
import { HouseRuleContext } from "./rule-context.mjs"

export class HousePrivate {
  static owner(targetRel, settings) {
    const segments = HousePaths.segments(targetRel)
    for (let index = 0; index < segments.length; index += 1) {
      const parent = segments.slice(0, index).join("/")
      const match = settings.privateFolders.some(
        (entry) =>
          entry.regex.test(segments[index]) &&
          (!entry.under || (index > 0 && HousePaths.within(parent, entry.under))),
      )
      if (match) return parent
    }
    return null
  }

  static allowed(importerRel, specifier, settings) {
    const target = HouseImports.target(specifier, importerRel, settings.aliases)
    if (target === null) return { ok: true }
    const owner = HousePrivate.owner(target, settings)
    if (owner === null || HousePaths.within(importerRel, owner)) return { ok: true }
    return { ok: false, owner, target }
  }
}

export const privateImports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "A private folder (such as app/**/_components) is imported only from its parent subtree",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      outside:
        "{{target}} is private to {{owner}}/. Import it only from inside {{owner}}/, or move it to a shared folder.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    if (!file.inTree || file.settings.privateFolders.length === 0) return {}
    return HouseImports.visitors((node, specifier) => {
      const result = HousePrivate.allowed(file.rel, specifier, file.settings)
      if (result.ok) return
      context.report({
        node,
        messageId: "outside",
        data: { owner: result.owner, target: result.target },
      })
    })
  },
}
