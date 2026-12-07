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
