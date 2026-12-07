import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { afterAll, describe, expect, it } from "vitest"
import { HouseCommentCheck, noComments } from "./no-comments.mjs"
import { housePlugin } from "./plugin.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-no-comments-")))
const at = (rel) => path.join(root, rel)
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(at(rel)), { recursive: true })
  fs.writeFileSync(at(rel), text)
}

write(
  "src/core/listed.md",
  "# listed\n\n## Suppressions\n\n- `no-console`\n- `@ts-expect-error`\n\n## Tests\n\n- none\n",
)
write("src/core/partial.md", "# partial\n\n## Suppressions\n\n- `no-console`\n")
write(
  "src/core/prose.md",
  "# prose\n\n## Suppressions\n\nWe never disable `no-console` here.\n- see `no-alert` too\n",
)
write(
  "src/core/locked.md",
  "# locked\n\n## Suppressions\n\n- `house/sibling-test` — not honoured\n- `no-console` — fine\n",
)
write("src/core/unlisted.md", "# unlisted\n\n## Tests\n\n- `no-console` is not an entry here\n")

afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const parser = tseslint.parser
const options = [{ root, roots: ["src", "tools"], privateDirs: ["tools/local"] }]
const tester = new RuleTester({
  languageOptions: { parser },
  linterOptions: { reportUnusedDisableDirectives: "off" },
  plugins: { house: housePlugin },
})

tester.run("no-comments", noComments, {
  valid: [
    { code: "export const a = 1", filename: at("src/core/clean.ts"), options },
    { code: "// outside the roots\nexport const a = 1", filename: at("vendor/a.ts"), options },
    { code: "// private\nexport const a = 1", filename: at("tools/local/a.mjs"), options },
    { code: "// build output\nexport const a = 1", filename: at("src/dist/a.js"), options },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(1)",
      filename: at("src/core/listed.ts"),
      options,
    },
    {
      code: "/* eslint-disable-next-line no-console -- reason */\nconsole.log(2)",
      filename: at("src/core/listed.ts"),
      options,
    },
    {
      code: "// @ts-expect-error untyped\nexport const b: number = 'x'",
      filename: at("src/core/listed.ts"),
      options,
    },
    {
      code: "export const C = () => <a href='x'>http://example.test // text, not a comment</a>",
      filename: at("src/core/Link.tsx"),
      options,
      languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    },
  ],
  invalid: [
    {
      code: "// line\nexport const a = 1",
      filename: at("src/core/line.ts"),
      options,
      errors: [{ messageId: "comment", line: 1, data: { doc: "src/core/line.md" } }],
    },
    {
      code: "export const a = 1 /* block */",
      filename: at("tools/build.mjs"),
      options,
      errors: [{ messageId: "comment", data: { doc: "tools/build.md" } }],
    },
    {
      code: "/** doc */\nexport function f() {}",
      filename: at("src/core/use-thing.ts"),
      options,
      errors: [{ messageId: "comment" }],
    },
    {
      code: "#!/usr/bin/env node\nexport const a = 1",
      filename: at("tools/run.mjs"),
      options,
      errors: [{ messageId: "comment", line: 1 }],
    },
    {
      code: "export const C = () => (\n  <div>\n    {/* jsx */}\n  </div>\n)",
      filename: at("src/core/Card.tsx"),
      options,
      languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      errors: [{ messageId: "comment", line: 3 }],
    },
    {
      code: "// test comment\nexport {}",
      filename: at("src/core/Shell.test.tsx"),
      options,
      errors: [{ messageId: "comment" }],
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(3)",
      filename: at("src/core/unlisted.ts"),
      options,
      errors: [
        {
          messageId: "suppression",
          data: { names: "no-console", doc: "src/core/unlisted.md" },
        },
      ],
    },
    {
      code: "// eslint-disable-next-line no-console, no-alert\nconsole.log(4)",
      filename: at("src/core/partial.ts"),
      options,
      errors: [
        {
          messageId: "suppression",
          data: { names: "no-console, no-alert", doc: "src/core/partial.md" },
        },
      ],
    },
    {
      code: "// @ts-expect-error untyped\nexport const b: number = 'y'",
      filename: at("src/core/partial.ts"),
      options,
      errors: [{ messageId: "suppression" }],
    },
    {
      code: "// eslint-disable-next-line\nconsole.log(5)",
      filename: at("src/core/listed.ts"),
      options,
      errors: [{ messageId: "comment" }],
    },
    {
      code: "// eslint-disable-next-line no-alert\nalert(1)",
      filename: at("src/core/prose.ts"),
      options,
      errors: [{ messageId: "suppression", data: { names: "no-alert", doc: "src/core/prose.md" } }],
    },
    {
      code: "// eslint-disable-next-line house/sibling-test\nexport const y = 1",
      filename: at("src/core/locked.ts"),
      options,
      errors: [
        { messageId: "locked", data: { prefix: "house/", names: "house/sibling-test" }, line: 1 },
      ],
    },
    {
      code: "// eslint-disable-next-line no-console, house/no-comments -- why\nconsole.log(8)",
      filename: at("src/core/locked.ts"),
      options,
      errors: [{ messageId: "locked", data: { prefix: "house/", names: "house/no-comments" } }],
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(9)",
      filename: at("src/core/listed.ts"),
      options: [{ ...options[0], suppressionPrefix: "no-" }],
      errors: [{ messageId: "locked", data: { prefix: "no-", names: "no-console" } }],
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(6)",
      filename: at("src/core/missing-doc.mjs"),
      options,
      errors: [
        {
          messageId: "suppression",
          data: { names: "no-console", doc: "src/core/missing-doc.md" },
        },
      ],
    },
  ],
})

describe("HouseCommentCheck", () => {
  it("classifies a comment body", () => {
    const listed = "## Suppressions\n\n- `no-console`\n"
    expect(
      HouseCommentCheck.problem(" eslint-disable-next-line no-console", listed, "house/"),
    ).toBe(null)
    expect(HouseCommentCheck.problem(" note", listed, "house/")).toEqual({
      messageId: "comment",
      names: [],
    })
    expect(HouseCommentCheck.problem(" eslint-disable-next-line no-alert", null, "house/")).toEqual(
      { messageId: "suppression", names: ["no-alert"] },
    )
  })

  it("restores the #! of a shebang body", () => {
    expect(HouseCommentCheck.body({ type: "Shebang", value: "/usr/bin/env node" })).toBe(
      "#!/usr/bin/env node",
    )
    expect(HouseCommentCheck.body({ type: "Line", value: " x" })).toBe(" x")
  })
})
