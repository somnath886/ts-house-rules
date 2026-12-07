import path from "node:path"
import { HouseModuleKind } from "./module-kind.mjs"
import { HouseNaming } from "./naming.mjs"
import { HouseRuleContext } from "./rule-context.mjs"

export class HouseFileCheck {
  static problems(rel, program, settings) {
    const naming = settings.naming
    const found = []
    const dirs = HouseNaming.badDirs(rel, naming)
    if (dirs.length > 0) found.push({ messageId: "dir", data: { dirs: dirs.join(", ") } })
    const component = program ? HouseModuleKind.isComponentModule(rel, program) : false
    const problem = HouseNaming.fileProblem(rel, component, naming)
    const from = path.posix.basename(rel)
    if (problem === "pascal" || problem === "kebab") {
      const to = HouseNaming.renamed(rel, problem)
      const tool = problem === "pascal" ? HouseNaming.generatedBy(rel, naming) : null
      found.push(
        tool
          ? { messageId: "generated", data: { from, to, tool } }
          : { messageId: problem, data: { from, to } },
      )
    } else if (problem === "suffix") {
      const allowed = naming.qualifiers.map((word) => `.${word}`).join(", ")
      found.push({ messageId: "suffix", data: { allowed } })
    } else if (problem) {
      found.push({ messageId: problem, data: {} })
    }
    return found
  }
}

export const fileNaming = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Component files are PascalCase, every other file and every directory is kebab-case",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      pascal:
        "This file exports a React component, so its name is PascalCase: rename {{from}} → {{to}}.",
      generated:
        "{{tool}} writes kebab-case files, but a component file is PascalCase: rename {{from}} → {{to}} (in two git mv steps on a case-insensitive file system).",
      kebab:
        "This file exports no React component, so its name is kebab-case: rename {{from}} → {{to}}.",
      suffix: "Only {{allowed}} (or a final .config) may sit between the name and the extension.",
      case: "File names are kebab-case or PascalCase.",
      dir: "Directories are kebab-case: {{dirs}}.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    if (!file.inTree) return {}
    return {
      Program(program) {
        for (const problem of HouseFileCheck.problems(file.rel, program, file.settings)) {
          context.report({ node: program, ...problem })
        }
      },
    }
  },
}
