import { HouseRuleContext } from "./rule-context.mjs"

export class HouseRawHtml {
  static PROPERTIES = new Set(["innerHTML", "outerHTML"])

  static ATTRIBUTE = "dangerouslySetInnerHTML"

  static EXCEPTIONS = {
    listed:
      "A static, data-free exception takes an eslint-disable-next-line {{rule}} directive, listed under ## Suppressions in the sibling .md.",
    config:
      "A static, data-free exception takes a per-file override of {{rule}} in the ESLint config.",
  }

  static name(member) {
    if (member?.type !== "MemberExpression") return null
    if (!member.computed && member.property.type === "Identifier") return member.property.name
    if (member.computed && member.property.type === "Literal") return String(member.property.value)
    return null
  }

  static isAttribute(node) {
    return node.name?.type === "JSXIdentifier" && node.name.name === HouseRawHtml.ATTRIBUTE
  }

  static isAssignment(node) {
    if (!HouseRawHtml.PROPERTIES.has(HouseRawHtml.name(node.left) ?? "")) return false
    return HouseRawHtml.name(node.left.object) !== "dataset"
  }

  static isCall(node) {
    const name = HouseRawHtml.name(node.callee)
    if (name === "insertAdjacentHTML") return true
    if (name !== "write" && name !== "writeln") return false
    const owner = node.callee.object
    return owner.type === "Identifier" && owner.name === "document"
  }

  static exception(rule, settings) {
    const text = (settings.suppressible ?? []).includes(rule)
      ? HouseRawHtml.EXCEPTIONS.listed
      : HouseRawHtml.EXCEPTIONS.config
    return text.replace("{{rule}}", rule)
  }
}

export const noRawHtml = {
  meta: {
    type: "problem",
    docs: { description: "Data renders as text: no raw HTML sinks" },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      attribute: "No dangerouslySetInnerHTML: render data through React as text. {{exception}}",
      assignment:
        "No innerHTML/outerHTML assignment: build the element with text nodes. {{exception}}",
      call: "No insertAdjacentHTML or document.write: build the element with text nodes. {{exception}}",
    },
  },
  create(context) {
    const settings = HouseRuleContext.settings(context)
    const data = { exception: HouseRawHtml.exception(context.id, settings) }
    return {
      JSXAttribute(node) {
        if (HouseRawHtml.isAttribute(node)) context.report({ node, messageId: "attribute", data })
      },
      AssignmentExpression(node) {
        if (HouseRawHtml.isAssignment(node)) {
          context.report({ node, messageId: "assignment", data })
        }
      },
      CallExpression(node) {
        if (HouseRawHtml.isCall(node)) context.report({ node, messageId: "call", data })
      },
    }
  },
}
