import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Linter, RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { afterAll, describe, expect, it } from "vitest"
import { HouseRawHtml, noRawHtml } from "./no-raw-html.mjs"
import { housePlugin } from "./plugin.mjs"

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
    {
      code: "el.innerHTML = text",
      filename,
      errors: [
        {
          message:
            "No innerHTML/outerHTML assignment: build the element with text nodes. A static, data-free exception takes a per-file override of rule-to-test/no-raw-html in the ESLint config.",
        },
      ],
    },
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
  it("names the exception the comment rule accepts", () => {
    const rule = "house/no-raw-html"
    expect(HouseRawHtml.exception(rule, { suppressible: [rule] })).toBe(
      "A static, data-free exception takes an eslint-disable-next-line house/no-raw-html directive, listed under ## Suppressions in the sibling .md.",
    )
    expect(HouseRawHtml.exception(rule, { suppressible: [] })).toBe(
      "A static, data-free exception takes a per-file override of house/no-raw-html in the ESLint config.",
    )
    expect(HouseRawHtml.exception(rule, {})).toContain("per-file override")
  })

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

describe("house/no-raw-html with house/no-comments", () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-raw-html-")))
  fs.mkdirSync(path.join(root, "src"), { recursive: true })
  fs.writeFileSync(
    path.join(root, "src/Listed.md"),
    "# Listed.tsx\n\n## Suppressions\n\n- `house/no-raw-html` — static markup\n",
  )

  afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

  const sink = '<div dangerouslySetInnerHTML={{ __html: "<b>static</b>" }} />'
  const suppressed = `export const C = () => (\n  // eslint-disable-next-line house/no-raw-html\n  ${sink}\n)`
  const lint = (rel, code, config = {}) => {
    const linter = new Linter({ configType: "flat", cwd: root })
    const configs = [
      {
        files: ["**/*.tsx"],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { house: housePlugin },
        settings: { house: { config: { root, ...config } } },
        rules: { "house/no-raw-html": "error", "house/no-comments": "error" },
      },
    ]
    return linter
      .verify(code, configs, path.join(root, rel))
      .map((message) => `${message.ruleId}:${message.messageId} ${message.message}`)
  }

  it("tells the author to add the suppression the comment rule honours", () => {
    const [message, ...rest] = lint("src/Listed.tsx", `export const C = () => ${sink}`)
    expect(rest).toEqual([])
    expect(message).toBe(
      "house/no-raw-html:attribute No dangerouslySetInnerHTML: render data through React as text. A static, data-free exception takes an eslint-disable-next-line house/no-raw-html directive, listed under ## Suppressions in the sibling .md.",
    )
    expect(lint("src/Listed.tsx", suppressed)).toEqual([])
  })

  it("still wants the directive listed in the sibling doc", () => {
    const messages = lint("src/Unlisted.tsx", suppressed)
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain("house/no-comments:suppression")
  })

  it("points at a config override once the rule is locked again", () => {
    const locked = { suppressible: [] }
    const [message] = lint("src/Listed.tsx", `export const C = () => ${sink}`, locked)
    expect(message).toContain("takes a per-file override of house/no-raw-html in the ESLint config")
    const messages = lint("src/Listed.tsx", suppressed, locked)
    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain("house/no-comments:locked")
  })
})
