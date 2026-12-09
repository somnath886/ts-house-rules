import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Linter, RuleTester } from "eslint"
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
write("src/core/Raw.md", "# Raw\n\n## Suppressions\n\n- `house/no-raw-html` — static markup\n")
write("src/core/unlisted.md", "# unlisted\n\n## Tests\n\n- `no-console` is not an entry here\n")
write("src/ui/Raw.md", "# Raw\n\n## Suppressions\n\n- `house/no-raw-html` — static markup\n")
write(
  "src/core/extra.md",
  "# extra\n\n## Suppressions\n\n- `extra/open` — static\n- `extra/closed` — not honoured\n- `third/rule` — another namespace\n",
)
write("src/ui/extra.md", "# extra\n\n## Suppressions\n\n- `extra/open` — static\n")

afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const parser = tseslint.parser
const options = [{ root, roots: ["src", "tools"], privateDirs: ["tools/local"] }]
const scoped = [{ ...options[0], commentRoots: ["src/core", "vendor"] }]
const tracked = [{ ...options[0], skipDirs: ["node_modules"] }]
const extraLock = {
  suppressionPrefix: ["house/", "extra/"],
  suppressible: ["house/no-raw-html", "extra/open"],
}
const multi = [{ ...options[0], ...extraLock }]
const multiScoped = [{ ...scoped[0], ...extraLock }]
const flag = {
  create: (context) => ({
    Identifier(node) {
      if (node.name === "flagged") context.report({ node, message: "flagged" })
    },
  }),
}
const extraPlugin = { rules: { open: flag, closed: flag } }
const thirdPlugin = { rules: { rule: flag } }
const tester = new RuleTester({
  languageOptions: { parser },
  linterOptions: { reportUnusedDisableDirectives: "off" },
  plugins: { house: housePlugin, extra: extraPlugin, third: thirdPlugin },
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
      code: "// outside the comment roots\nexport const a = 1",
      filename: at("tools/a.mjs"),
      options: scoped,
    },
    {
      code: "// a root, not a comment root\nexport const a = 1",
      filename: at("src/ui/a.ts"),
      options: scoped,
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html\nel.innerHTML = '<b>static</b>'",
      filename: at("src/core/Raw.ts"),
      options,
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(1)\n// @ts-expect-error x\nexport const b: number = 'x'",
      filename: at("src/ui/a.ts"),
      options: scoped,
    },
    {
      code: "/* eslint-disable no-console, no-alert -- a script */\nconsole.log(1)",
      filename: at("tools/a.mjs"),
      options: scoped,
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html, no-console\nel.innerHTML = '<b>static</b>'",
      filename: at("src/ui/Raw.ts"),
      options: scoped,
    },
    {
      code: "// eslint-disable-next-line house/sibling-test\nexport const a = 1",
      filename: at("other/a.ts"),
      options: scoped,
    },
    {
      code: "// eslint-disable-next-line extra/open\nexport const flagged = 1",
      filename: at("src/core/extra.ts"),
      options: multi,
    },
    {
      code: "// eslint-disable-next-line third/rule\nexport const flagged = 1",
      filename: at("src/core/extra.ts"),
      options: multi,
    },
    {
      code: "/* eslint-disable third/rule */\nexport const a = 1",
      filename: at("src/ui/extra.ts"),
      options: multiScoped,
    },
    {
      code: "// eslint-disable-next-line extra/open\nexport const flagged = 1",
      filename: at("src/ui/extra.ts"),
      options: multiScoped,
    },
    {
      code: "/* eslint-disable extra/closed */\nexport const a = 1",
      filename: at("src/ui/extra.ts"),
      options: scoped,
    },
    {
      code: "// eslint-disable-next-line\nexport const a = 1",
      filename: at("src/ui/a.ts"),
      options: [{ ...scoped[0], suppressionPrefix: [] }],
    },
    {
      code: "// eslint-disable-next-line house/sibling-test\nexport const a = 1",
      filename: at("src/core/locked.ts"),
      options: [{ ...options[0], suppressionPrefix: [] }],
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
      code: "// in a comment root\nexport const a = 1",
      filename: at("src/core/deep/a.ts"),
      options: scoped,
      errors: [{ messageId: "comment" }],
    },
    {
      code: "// a comment root outside the roots\nexport const a = 1",
      filename: at("vendor/a.ts"),
      options: scoped,
      errors: [{ messageId: "comment", data: { doc: "vendor/a.md" } }],
    },
    {
      code: "// a tracked folder named like build output\nexport const a = 1",
      filename: at("src/coverage/a.ts"),
      options: tracked,
      errors: [{ messageId: "comment" }],
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html\nel.innerHTML = '<b>static</b>'",
      filename: at("src/core/unlisted.ts"),
      options,
      errors: [
        {
          messageId: "suppression",
          data: { names: "house/no-raw-html", doc: "src/core/unlisted.md" },
        },
      ],
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html\nel.innerHTML = '<b>static</b>'",
      filename: at("src/core/Raw.ts"),
      options: [{ ...options[0], suppressible: [] }],
      errors: [
        { messageId: "locked", data: { namespaces: "house/*", names: "house/no-raw-html" } },
      ],
    },
    {
      code: "export const a = 1 /* block */",
      filename: at("tools/build.mjs"),
      options,
      errors: [{ messageId: "comment", data: { doc: "tools/build.md" } }],
    },
    {
      code: "// eslint-disable-next-line house/sibling-test\nexport const a = 1",
      filename: at("src/ui/a.ts"),
      options: scoped,
      errors: [
        { messageId: "locked", data: { namespaces: "house/*", names: "house/sibling-test" } },
      ],
    },
    {
      code: "/* eslint-disable no-console, house/file-naming */\nexport const a = 1",
      filename: at("tools/a.mjs"),
      options: scoped,
      errors: [
        { messageId: "locked", data: { namespaces: "house/*", names: "house/file-naming" } },
      ],
    },
    {
      code: "export const a = 1 // eslint-disable-line house/private-imports",
      filename: at("src/ui/a.ts"),
      options: [{ ...scoped[0], commentRoots: [] }],
      errors: [{ messageId: "locked" }],
    },
    {
      code: "// eslint-disable-next-line\nexport const a = 1",
      filename: at("src/ui/a.ts"),
      options: scoped,
      errors: [{ messageId: "bare", data: { namespaces: "house/*" } }],
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html\nel.innerHTML = '<b>static</b>'",
      filename: at("src/ui/unlisted.ts"),
      options: scoped,
      errors: [
        {
          messageId: "suppression",
          data: { names: "house/no-raw-html", doc: "src/ui/unlisted.md" },
        },
      ],
    },
    {
      code: "el.innerHTML = '<b>static</b>' // eslint-disable-line house/no-raw-html",
      filename: at("src/ui/Raw.ts"),
      options: scoped,
      errors: [{ messageId: "form", data: { names: "house/no-raw-html", doc: "src/ui/Raw.md" } }],
    },
    {
      code: "// eslint-disable-next-line house/no-raw-html\nel.innerHTML = '<b>static</b>'",
      filename: at("src/ui/Raw.ts"),
      options: [{ ...scoped[0], suppressible: [] }],
      errors: [
        { messageId: "locked", data: { namespaces: "house/*", names: "house/no-raw-html" } },
      ],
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
        {
          messageId: "locked",
          data: { namespaces: "house/*", names: "house/sibling-test" },
          line: 1,
        },
      ],
    },
    {
      code: "// eslint-disable-next-line no-console, house/no-comments -- why\nconsole.log(8)",
      filename: at("src/core/locked.ts"),
      options,
      errors: [
        { messageId: "locked", data: { namespaces: "house/*", names: "house/no-comments" } },
      ],
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(9)",
      filename: at("src/core/listed.ts"),
      options: [{ ...options[0], suppressionPrefix: "no-" }],
      errors: [{ messageId: "locked", data: { namespaces: "no-*", names: "no-console" } }],
    },
    {
      code: "// eslint-disable-next-line extra/closed\nexport const flagged = 1",
      filename: at("src/core/extra.ts"),
      options: multi,
      errors: [{ messageId: "locked", data: { namespaces: "extra/*", names: "extra/closed" } }],
    },
    {
      code: "// eslint-disable-next-line extra/open\nexport const flagged = 1",
      filename: at("src/core/extra.ts"),
      options: [{ ...multi[0], suppressible: ["house/no-raw-html"] }],
      errors: [{ messageId: "locked", data: { namespaces: "extra/*", names: "extra/open" } }],
    },
    {
      code: "// eslint-disable-next-line house/sibling-test, extra/closed\nexport const a = 1",
      filename: at("src/core/extra.ts"),
      options: multi,
      errors: [
        {
          messageId: "locked",
          data: { namespaces: "house/*, extra/*", names: "house/sibling-test, extra/closed" },
        },
      ],
    },
    {
      code: "/* eslint-disable extra/closed */\nexport const a = 1",
      filename: at("src/ui/extra.ts"),
      options: multiScoped,
      errors: [{ messageId: "locked", data: { namespaces: "extra/*", names: "extra/closed" } }],
    },
    {
      code: "// eslint-disable-next-line\nexport const a = 1",
      filename: at("src/ui/a.ts"),
      options: multiScoped,
      errors: [{ messageId: "bare", data: { namespaces: "house/*, extra/*" } }],
    },
    {
      code: "export const flagged = 1 // eslint-disable-line extra/open",
      filename: at("src/ui/extra.ts"),
      options: multiScoped,
      errors: [{ messageId: "form", data: { names: "extra/open", doc: "src/ui/extra.md" } }],
    },
    {
      code: "// eslint-disable-next-line no-console\nconsole.log(10)",
      filename: at("src/core/listed.ts"),
      options: [{ ...options[0], suppressionPrefix: [""] }],
      errors: [{ messageId: "locked", data: { namespaces: "*", names: "no-console" } }],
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
    const raw = "## Suppressions\n\n- `house/no-raw-html`\n"
    const body = " eslint-disable-next-line house/no-raw-html"
    expect(HouseCommentCheck.problem(body, raw, "house/")).toEqual({
      messageId: "locked",
      names: ["house/no-raw-html"],
    })
    expect(HouseCommentCheck.problem(body, raw, "house/", ["house/no-raw-html"])).toBe(null)
  })

  it("keeps the lock on a directive outside the comment roots, and lets plain comments be", () => {
    const listed = "## Suppressions\n\n- `house/no-raw-html`\n"
    const open = ["house/no-raw-html"]
    const lock = (body, markdown = null, suppressible = open) =>
      HouseCommentCheck.lockProblem(body, markdown, "house/", suppressible)
    expect(lock(" a note")).toBe(null)
    expect(lock(" @ts-expect-error why")).toBe(null)
    expect(lock(" eslint-disable-next-line no-console")).toBe(null)
    expect(lock(" eslint-disable no-console, no-alert")).toBe(null)
    expect(lock(" eslint-disable")).toEqual({ messageId: "bare", names: [] })
    expect(lock(" eslint-disable-next-line -- all of it")).toEqual({ messageId: "bare", names: [] })
    expect(lock(" eslint-disable-next-line no-console, house/file-naming")).toEqual({
      messageId: "locked",
      names: ["house/file-naming"],
    })
    expect(lock(" eslint-disable house/no-comments")).toEqual({
      messageId: "locked",
      names: ["house/no-comments"],
    })
    const raw = " eslint-disable-next-line house/no-raw-html, no-console"
    expect(lock(raw, listed)).toBe(null)
    expect(lock(raw)).toEqual({ messageId: "suppression", names: ["house/no-raw-html"] })
    expect(lock(raw, listed, [])).toEqual({ messageId: "locked", names: ["house/no-raw-html"] })
    expect(lock(" eslint-disable house/no-raw-html", listed)).toEqual({
      messageId: "form",
      names: ["house/no-raw-html"],
    })
    expect(HouseCommentCheck.lockProblem(" eslint-disable-next-line house/x", null, "acme/")).toBe(
      null,
    )
  })

  it("locks every namespace of a prefix list, in the comment roots and outside them", () => {
    const prefixes = ["house/", "extra/"]
    const open = ["house/no-raw-html", "extra/open"]
    const listed = "## Suppressions\n\n- `extra/open`\n- `extra/closed`\n- `third/rule`\n"
    const problem = (rules, suppressible = open) =>
      HouseCommentCheck.problem(
        ` eslint-disable-next-line ${rules}`,
        listed,
        prefixes,
        suppressible,
      )
    expect(problem("extra/open")).toBe(null)
    expect(problem("third/rule")).toBe(null)
    expect(problem("extra/closed")).toEqual({ messageId: "locked", names: ["extra/closed"] })
    expect(problem("extra/open", ["house/no-raw-html"])).toEqual({
      messageId: "locked",
      names: ["extra/open"],
    })
    const lock = (body, markdown = listed) =>
      HouseCommentCheck.lockProblem(body, markdown, prefixes, open)
    expect(lock(" eslint-disable third/rule")).toBe(null)
    expect(lock(" eslint-disable-next-line extra/open")).toBe(null)
    expect(lock(" eslint-disable-next-line extra/open", null)).toEqual({
      messageId: "suppression",
      names: ["extra/open"],
    })
    expect(lock(" eslint-disable extra/closed, house/file-naming")).toEqual({
      messageId: "locked",
      names: ["extra/closed", "house/file-naming"],
    })
    expect(lock(" eslint-disable")).toEqual({ messageId: "bare", names: [] })
  })

  it("locks nothing with an empty prefix list, and every rule with an empty prefix", () => {
    expect(HouseCommentCheck.lockProblem(" eslint-disable", null, [], [])).toBe(null)
    expect(HouseCommentCheck.lockProblem(" eslint-disable house/no-comments", null, [])).toBe(null)
    expect(HouseCommentCheck.lockProblem(" eslint-disable no-console", null, "")).toEqual({
      messageId: "locked",
      names: ["no-console"],
    })
    expect(HouseCommentCheck.lockProblem(" eslint-disable no-console", null, [""])).toEqual({
      messageId: "locked",
      names: ["no-console"],
    })
  })

  it("names the namespaces a message is about", () => {
    const prefixes = ["house/", "extra/"]
    const locked = (names) => ({ messageId: "locked", names })
    expect(HouseCommentCheck.namespaces(locked(["extra/closed"]), prefixes)).toBe("extra/*")
    expect(HouseCommentCheck.namespaces(locked(["extra/a", "extra/b"]), prefixes)).toBe("extra/*")
    expect(HouseCommentCheck.namespaces(locked(["house/a"]), "house/")).toBe("house/*")
    expect(HouseCommentCheck.namespaces({ messageId: "bare", names: [] }, prefixes)).toBe(
      "house/*, extra/*",
    )
    expect(HouseCommentCheck.namespaces({ messageId: "bare", names: [] }, "")).toBe("*")
    expect(HouseCommentCheck.namespaces({ messageId: "comment", names: [] }, [])).toBe("")
  })

  it("keeps a second plugin's locked rule reported while ESLint honours its directive", () => {
    const lint = (code, filename, suppressible) =>
      new Linter({ configType: "flat", cwd: root }).verify(
        code,
        [
          {
            files: ["**/*.ts"],
            languageOptions: { parser },
            linterOptions: { reportUnusedDisableDirectives: "off" },
            plugins: { house: housePlugin, extra: extraPlugin },
            rules: {
              "house/no-comments": ["error", { ...multi[0], suppressible }],
              "extra/open": "error",
              "extra/closed": "error",
            },
          },
        ],
        at(filename),
      )
    const ids = (messages) => messages.map((message) => message.ruleId ?? message.message)
    const open = "// eslint-disable-next-line extra/open\nexport const flagged = 1\n"
    expect(ids(lint(open, "src/core/extra.ts", extraLock.suppressible))).toEqual(["extra/closed"])
    expect(ids(lint(open, "src/core/extra.ts", ["house/no-raw-html"]))).toEqual([
      "house/no-comments",
      "extra/closed",
    ])
    const closed = "// eslint-disable-next-line extra/closed\nexport const flagged = 1\n"
    expect(ids(lint(closed, "src/core/extra.ts", extraLock.suppressible))).toEqual([
      "house/no-comments",
      "extra/open",
    ])
  })

  it("restores the #! of a shebang body", () => {
    expect(HouseCommentCheck.body({ type: "Shebang", value: "/usr/bin/env node" })).toBe(
      "#!/usr/bin/env node",
    )
    expect(HouseCommentCheck.body({ type: "Line", value: " x" })).toBe(" x")
  })
})
