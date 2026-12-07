import { HouseRuleContext } from "./rule-context.mjs"

export class HouseRawHtml {
  static PROPERTIES = new Set(["innerHTML", "outerHTML"])

  static ATTRIBUTE = "dangerouslySetInnerHTML"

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
}

export const noRawHtml = {
  meta: {
    type: "problem",
    docs: { description: "Data renders as text: no raw HTML sinks" },
    schema: HouseRuleContext.OPTIONS_SCHEMA,
    messages: {
      attribute:
        "No dangerouslySetInnerHTML: render data through React as text. A static, data-free exception needs a ## Suppressions entry.",
      assignment: "No innerHTML/outerHTML assignment: build the element with text nodes.",
      call: "No insertAdjacentHTML or document.write: build the element with text nodes.",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (HouseRawHtml.isAttribute(node)) context.report({ node, messageId: "attribute" })
      },
      AssignmentExpression(node) {
        if (HouseRawHtml.isAssignment(node)) context.report({ node, messageId: "assignment" })
      },
      CallExpression(node) {
        if (HouseRawHtml.isCall(node)) context.report({ node, messageId: "call" })
      },
    }
  },
}
