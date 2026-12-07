import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HouseRawHtml, noRawHtml } from "./no-raw-html.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const filename = path.resolve("/repo/src/ui/Card.tsx")
const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

tester.run("no-raw-html", noRawHtml, {
  valid: [
    { code: "const a = <p>{text}</p>", filename },
    { code: "el.textContent = text", filename },
    { code: "el.dataset.innerHTML = text", filename },
    { code: "logger.write(text)", filename },
    { code: "const html = { innerHTML: 1 }", filename },
  ],
  invalid: [
    {
      code: "const a = <div dangerouslySetInnerHTML={{ __html: text }} />",
      filename,
      errors: [{ messageId: "attribute" }],
    },
    { code: "el.innerHTML = text", filename, errors: [{ messageId: "assignment" }] },
    { code: 'el["outerHTML"] = text', filename, errors: [{ messageId: "assignment" }] },
    {
      code: 'el.insertAdjacentHTML("beforeend", text)',
      filename,
      errors: [{ messageId: "call" }],
    },
    { code: "document.write(text)", filename, errors: [{ messageId: "call" }] },
    { code: "document.writeln(text)", filename, errors: [{ messageId: "call" }] },
  ],
})

describe("HouseRawHtml", () => {
  it("reads static and literal member names only", () => {
    const member = (property, computed) => ({ type: "MemberExpression", computed, property })
    expect(HouseRawHtml.name(member({ type: "Identifier", name: "innerHTML" }, false))).toBe(
      "innerHTML",
    )
    expect(HouseRawHtml.name(member({ type: "Literal", value: "outerHTML" }, true))).toBe(
      "outerHTML",
    )
    expect(HouseRawHtml.name(member({ type: "Identifier", name: "key" }, true))).toBeNull()
    expect(HouseRawHtml.name({ type: "Identifier", name: "x" })).toBeNull()
  })
})
