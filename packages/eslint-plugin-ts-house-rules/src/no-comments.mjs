import { HousePaths } from "./paths.mjs"
import { HouseRuleContext } from "./rule-context.mjs"
import { HouseScope } from "./scope.mjs"
import { HouseSuppressions } from "./suppressions.mjs"

export class HouseCommentCheck {
  static problem(body, markdown, prefix, suppressible = []) {
    if (HouseSuppressions.allows(body, markdown, prefix, suppressible)) return null
    const directive = HouseSuppressions.directive(body)
    const names = directive ? directive.names : []
    const locked = names.filter((name) => HouseSuppressions.locked(name, prefix, suppressible))
    if (locked.length > 0) return { messageId: "locked", names: locked }
    return { messageId: directive ? "suppression" : "comment", names }
  }

  static lockProblem(body, markdown, prefix, suppressible = []) {
    const disabled = HouseSuppressions.disables(body)
    if (!disabled) return null
    if (disabled.names.length === 0) {
      return HouseSuppressions.prefixes(prefix).length > 0 ? { messageId: "bare", names: [] } : null
    }
    const names = disabled.names.filter((name) => HouseSuppressions.covered(name, prefix))
    const locked = names.filter((name) => HouseSuppressions.locked(name, prefix, suppressible))
    if (locked.length > 0) return { messageId: "locked", names: locked }
    if (names.length === 0) return null
    if (!disabled.nextLine) return { messageId: "form", names }
    const entries = HouseSuppressions.entries(HouseSuppressions.section(markdown))
    if (names.every((name) => entries.includes(name))) return null
    return { messageId: "suppression", names }
  }

  static namespaces(problem, prefix) {
    const prefixes =
      problem.messageId === "locked"
        ? problem.names.map((name) => HouseSuppressions.prefixOf(name, prefix))
        : HouseSuppressions.prefixes(prefix)
    return [...new Set(prefixes.filter((entry) => entry !== null))]
      .map((entry) => `${entry}*`)
      .join(", ")
  }

  static body(comment) {
    return comment.type === "Shebang" ? `#!${comment.value}` : comment.value
  }
}

export const noComments = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow comments in the comment roots; rationale belongs in the sibling .md",
    },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      comment: "Comments are not allowed here; move this into {{doc}}.",
      suppression:
        "Suppression '{{names}}' must be its own '- `rule` — reason' item under '## Suppressions' in {{doc}}.",
      locked: "{{namespaces}} rules can never be suppressed ('{{names}}'); fix the code instead.",
      bare: "A directive that names no rule silences {{namespaces}} rules too; name the rules it disables.",
      form: "'{{names}}' can only be suppressed with eslint-disable-next-line, listed under '## Suppressions' in {{doc}}.",
    },
  },
  create(context) {
    const file = HouseRuleContext.file(context)
    const everyComment = HouseScope.inCommentScope(file.filename, file.root, file.settings)
    if (!everyComment && !HouseScope.inScope(file.filename, file.root, file.settings)) return {}
    const check = everyComment ? HouseCommentCheck.problem : HouseCommentCheck.lockProblem
    const docPath = HouseScope.siblings(file.filename, file.settings).doc
    const doc = HousePaths.relative(docPath, file.root)
    const prefix = file.settings.suppressionPrefix
    const suppressible = file.settings.suppressible
    return {
      Program() {
        const markdown = HouseSuppressions.readDoc(docPath)
        for (const comment of context.sourceCode.getAllComments()) {
          const body = HouseCommentCheck.body(comment)
          const problem = check(body, markdown, prefix, suppressible)
          if (!problem) continue
          context.report({
            loc: comment.loc,
            messageId: problem.messageId,
            data: {
              doc,
              namespaces: HouseCommentCheck.namespaces(problem, prefix),
              names: problem.names.join(", "),
            },
          })
        }
      },
    }
  },
}
