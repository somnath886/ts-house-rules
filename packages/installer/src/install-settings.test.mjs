import { describe, expect, it } from "vitest"
import { InstallSettings } from "./install-settings.mjs"

const commands = (text) =>
  JSON.parse(text).hooks.PreToolUse.flatMap((group) => group.hooks.map((hook) => hook.command))

describe("InstallSettings.merge", () => {
  it("creates the hook when there is no settings file", () => {
    const { text, changed } = InstallSettings.merge(null)
    expect(changed).toBe(true)
    expect(JSON.parse(text)).toEqual({ hooks: { PreToolUse: [InstallSettings.entry()] } })
  })
  it("keeps every other setting and hook", () => {
    const before = {
      permissions: { allow: ["Bash(ls:*)"] },
      hooks: { PreToolUse: [{ matcher: "Edit", hooks: [{ type: "command", command: "x" }] }] },
    }
    const { text } = InstallSettings.merge(JSON.stringify(before))
    const after = JSON.parse(text)
    expect(after.permissions).toEqual(before.permissions)
    expect(commands(text)).toEqual(["x", InstallSettings.COMMAND])
  })
  it("is unchanged on a second merge", () => {
    const once = InstallSettings.merge("{}").text
    expect(InstallSettings.merge(once)).toEqual({ text: once, changed: false })
  })
  it("updates an older command for the same script in place", () => {
    const old = {
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [{ type: "command", command: "node ./.claude/hooks/commit-hygiene.mjs" }],
          },
        ],
      },
    }
    const { text } = InstallSettings.merge(JSON.stringify(old))
    expect(commands(text)).toEqual([InstallSettings.COMMAND])
    expect(JSON.parse(text).hooks.PreToolUse[0].hooks[0].timeout).toBe(InstallSettings.TIMEOUT)
  })
  it("throws on invalid JSON and wrong shapes", () => {
    expect(() => InstallSettings.merge("{")).toThrow("not valid JSON")
    expect(() => InstallSettings.merge("[]")).toThrow("not a JSON object")
    expect(() => InstallSettings.merge('{"hooks":[]}')).toThrow('"hooks" is not an object')
    expect(() => InstallSettings.merge('{"hooks":{"PreToolUse":{}}}')).toThrow("not an array")
  })
  it("treats a blank file as empty", () => {
    expect(JSON.parse(InstallSettings.merge("  \n").text).hooks.PreToolUse).toHaveLength(1)
  })
})

describe("InstallSettings.merge keeps the project's own values", () => {
  it("keeps a positive timeout and fixes only the command", () => {
    const own = {
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              { type: "command", command: "node .claude/hooks/commit-hygiene.mjs", timeout: 5 },
            ],
          },
        ],
      },
    }
    const hook = JSON.parse(InstallSettings.merge(JSON.stringify(own)).text).hooks.PreToolUse[0]
      .hooks[0]
    expect(hook).toEqual({ type: "command", command: InstallSettings.COMMAND, timeout: 5 })
  })
})

describe("InstallSettings.remove", () => {
  it("removes only our hook and the containers it leaves empty", () => {
    const once = InstallSettings.merge('{"model":"x"}').text
    expect(JSON.parse(InstallSettings.remove(once).text)).toEqual({ model: "x" })
    const mixed = JSON.stringify({
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              { type: "command", command: InstallSettings.COMMAND },
              { type: "command", command: "y" },
            ],
          },
        ],
        PostToolUse: [],
      },
    })
    expect(JSON.parse(InstallSettings.remove(mixed).text).hooks).toEqual({
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "y" }] }],
      PostToolUse: [],
    })
  })
  it("is unchanged when the hook is not there", () => {
    expect(InstallSettings.remove("{}\n")).toEqual({ text: "{}\n", changed: false })
    expect(InstallSettings.remove(null)).toEqual({ text: null, changed: false })
  })
})

describe("InstallSettings.registered and decide", () => {
  it("registered is false for missing or broken text", () => {
    expect(InstallSettings.registered(null)).toBe(false)
    expect(InstallSettings.registered("{")).toBe(false)
    expect(InstallSettings.registered(InstallSettings.merge(null).text)).toBe(true)
  })
  const fresh = { version: null, hook: null }
  const base = { flag: null, previous: fresh, registered: false, local: false }
  it("adds on a first install and keeps a registered hook", () => {
    expect(InstallSettings.decide(base)).toEqual({ want: "add", record: true, note: null })
    expect(
      InstallSettings.decide({
        ...base,
        previous: { version: "0.3.6", hook: null },
        registered: true,
      }),
    ).toMatchObject({ want: "add", record: true })
  })
  it("respects an opt-out and a hand removal, including from older manifests", () => {
    for (const previous of [
      { version: "0.3.7", hook: false },
      { version: "0.3.7", hook: true },
      { version: "0.3.6", hook: null },
    ]) {
      expect(InstallSettings.decide({ ...base, previous })).toMatchObject({
        want: "none",
        record: false,
      })
    }
  })
  it("follows --hook and --no-hook", () => {
    const off = { ...base, previous: { version: "1", hook: false } }
    expect(InstallSettings.decide({ ...off, flag: "on" })).toMatchObject({
      want: "add",
      record: true,
    })
    expect(InstallSettings.decide({ ...base, registered: true, flag: "off" })).toMatchObject({
      want: "remove",
      record: false,
    })
  })
  it("isEmpty is true only for an empty object or a blank file", () => {
    expect(InstallSettings.isEmpty("{}\n")).toBe(true)
    expect(InstallSettings.isEmpty("  ")).toBe(true)
    expect(
      InstallSettings.isEmpty(InstallSettings.remove(InstallSettings.merge(null).text).text),
    ).toBe(true)
    expect(InstallSettings.isEmpty('{"model":"x"}')).toBe(false)
    expect(InstallSettings.isEmpty("[]")).toBe(false)
    expect(InstallSettings.isEmpty("{ broken")).toBe(false)
    expect(InstallSettings.isEmpty(null)).toBe(false)
  })
  it("leaves settings.json alone when settings.local.json registers the hook", () => {
    expect(InstallSettings.decide({ ...base, local: true })).toMatchObject({
      want: "none",
      record: true,
    })
    expect(InstallSettings.decide({ ...base, local: true, flag: "on" })).toMatchObject({
      want: "none",
    })
  })
})
