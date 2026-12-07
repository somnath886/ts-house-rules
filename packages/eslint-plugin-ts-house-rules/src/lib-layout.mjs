import { HouseImports } from "./imports.mjs"
import { HousePaths } from "./paths.mjs"
import { HouseRuleContext } from "./rule-context.mjs"

export class HouseLibLayout {
  static stem(name) {
    return name.split(".")[0]
  }

  static locate(rel, layout) {
    const segments = HousePaths.segments(rel)
    const at = HousePaths.prefixLength(segments, HousePaths.segments(layout.dir))
    if (at < 0 || at >= segments.length) return null
    const rest = segments.slice(at)
    const layer = rest.length > 1 && Object.hasOwn(layout.layers, rest[0]) ? rest[0] : null
    return { layer, head: rest[0], direct: rest.length === 1 }
  }

  static allowed(head, layout) {
    const stem = HouseLibLayout.stem(head)
    return layout.allow.some((entry) => HouseLibLayout.stem(entry) === stem)
  }

  static placement(rel, layout) {
    const place = HouseLibLayout.locate(rel, layout)
    if (!place || place.layer !== null) return null
    if (HouseLibLayout.allowed(place.head, layout)) return null
    return {
      messageId: "placement",
      data: {
        dir: layout.dir,
        layers: Object.keys(layout.layers).join("/, ") + "/",
        path: rel,
      },
    }
  }

  static crossing(importerRel, targetRel, layout) {
    const from = HouseLibLayout.locate(importerRel, layout)
    const to = HouseLibLayout.locate(targetRel, layout)
    if (!from || !to || from.layer === null || to.layer === null) return null
    const allowed = layout.layers[from.layer] ?? []
    if (allowed.includes(to.layer)) return null
    return {
      messageId: "crossing",
      data: {
        from: from.layer,
        to: to.layer,
        target: targetRel,
        allowed: allowed.length > 0 ? allowed.join(", ") : "nothing in lib",
      },
    }
  }
}

export const libLayout = {
  meta: {
    type: "problem",
    docs: {
      description:
        "The lib folder holds only its layer folders, and a layer imports only the layers it may",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      placement: "{{dir}}/ holds only {{layers}}; move {{path}} into one of them.",
      crossing:
        "{{from}} code may not import {{to}} code ({{target}}); {{from}} may import {{allowed}}.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    const layout = file.settings.libLayout
    if (!file.inTree || !layout) return {}
    return {
      Program(program) {
        const problem = HouseLibLayout.placement(file.rel, layout)
        if (problem) context.report({ node: program, ...problem })
      },
      ...HouseImports.visitors((node, specifier) => {
        const target = HouseImports.target(specifier, file.rel, file.settings.aliases)
        if (target === null) return
        const problem = HouseLibLayout.crossing(file.rel, target, layout)
        if (problem) context.report({ node, ...problem })
      }),
    }
  },
}
