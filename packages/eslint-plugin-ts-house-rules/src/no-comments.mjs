import { HousePaths } from "./paths.mjs"
import { HouseRuleContext } from "./rule-context.mjs"
import { HouseScope } from "./scope.mjs"
import { HouseSuppressions } from "./suppressions.mjs"

export class HouseCommentCheck {
  static problem(body, markdown, prefix) {
    if (HouseSuppressions.allows(body, markdown, prefix)) return null
    const directive = HouseSuppressions.directive(body)
    const names = directive ? directive.names : []
    const locked = names.filter((name) => HouseSuppressions.locked(name, prefix))
    if (locked.length > 0) return { messageId: "locked", names: locked }
    return { messageId: directive ? "suppression" : "comment", names }
  }

  static body(comment) {
    return comment.type === "Shebang" ? `#!${comment.value}` : comment.value
  }
}

export const noComments = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow comments in the code roots; rationale belongs in the sibling .md",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      comment: "Comments are not allowed here; move this into {{doc}}.",
      suppression:
        "Suppression '{{names}}' must be its own '- `rule` — reason' item under '## Suppressions' in {{doc}}.",
      locked: "{{prefix}}* rules can never be suppressed ('{{names}}'); fix the code instead.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    if (!HouseScope.inScope(file.filename, file.root, file.settings)) return {}
    const docPath = HouseScope.siblings(file.filename, file.settings).doc
    const doc = HousePaths.relative(docPath, file.root)
    const prefix = file.settings.suppressionPrefix
    return {
      Program() {
        const markdown = HouseSuppressions.readDoc(docPath)
        for (const comment of context.sourceCode.getAllComments()) {
          const body = HouseCommentCheck.body(comment)
          const problem = HouseCommentCheck.problem(body, markdown, prefix)
          if (!problem) continue
          context.report({
            loc: comment.loc,
            messageId: problem.messageId,
            data: { doc, prefix, names: problem.names.join(", ") },
          })
        }
      },
    }
  },
}
