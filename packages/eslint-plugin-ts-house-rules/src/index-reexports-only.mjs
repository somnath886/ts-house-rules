import { HouseModuleKind } from "./module-kind.mjs"
import { HouseNaming } from "./naming.mjs"
import { HouseRuleContext } from "./rule-context.mjs"

export class HouseIndexCheck {
  static applies(rel) {
    return (
      HouseNaming.parts(rel).base === "index" && HouseNaming.isCode(rel) && !HouseNaming.isTest(rel)
    )
  }

  static ok(rel, program) {
    return !HouseIndexCheck.applies(rel) || HouseModuleKind.isPureReexport(program)
  }
}

export const indexReexportsOnly = {
  meta: {
    type: "suggestion",
    docs: { description: "An index file only re-exports; code lives in a named file" },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      index: "index files only re-export. Move the code into a named file and re-export it here.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    if (!file.inTree || !HouseIndexCheck.applies(file.rel)) return {}
    return {
      Program(program) {
        if (!HouseModuleKind.isPureReexport(program)) {
          context.report({ node: program, messageId: "index" })
        }
      },
    }
  },
}
