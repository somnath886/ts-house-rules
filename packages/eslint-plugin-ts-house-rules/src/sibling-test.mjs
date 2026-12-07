import fs from "node:fs"
import { HouseExports } from "./exports.mjs"
import { HousePaths } from "./paths.mjs"
import { HouseRuleContext } from "./rule-context.mjs"
import { HouseScope } from "./scope.mjs"

export class HouseSiblingTest {
  static expected(filePath, root, settings) {
    const base = HousePaths.relative(filePath, root).replace(/\.[^./]+$/, "")
    const exts = settings.testExtensions.map((ext) => ext.slice(".test.".length))
    return exts.length === 1 ? `${base}.test.${exts[0]}` : `${base}.test.{${exts.join(",")}}`
  }

  static hasTest(filePath, settings) {
    return HouseScope.siblings(filePath, settings).tests.some((test) => fs.existsSync(test))
  }
}

export const siblingTest = {
  meta: {
    type: "problem",
    docs: {
      description: "Require a colocated <name>.test.<ext> unless every export is type-only",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      missingTest: "Missing colocated unit test ({{expected}}).",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    if (!HouseScope.isSource(file.filename)) return {}
    if (!HouseScope.isTested(file.filename, file.root, file.settings)) return {}
    return {
      Program(program) {
        if (HouseExports.typeOnly(program)) return
        if (HouseSiblingTest.hasTest(file.filename, file.settings)) return
        const expected = HouseSiblingTest.expected(file.filename, file.root, file.settings)
        context.report({ node: program, messageId: "missingTest", data: { expected } })
      },
    }
  },
}
