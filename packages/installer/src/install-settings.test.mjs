import { describe, expect, it } from "vitest"
import { InstallSettings } from "./install-settings.mjs"

const COMMAND = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"'
const legacy = () => ({
  matcher: "Bash",
  hooks: [{ type: "command", command: COMMAND, timeout: 30 }],
})
const hooked = (extra = {}) => JSON.stringify({ ...extra, hooks: { PreToolUse: [legacy()] } })

describe("InstallSettings.parse", () => {
  it("throws on invalid JSON and wrong shapes", () => {
    expect(() => InstallSettings.parse("{")).toThrow("not valid JSON")
    expect(() => InstallSettings.parse("[]")).toThrow("not a JSON object")
    expect(() => InstallSettings.parse('{"hooks":[]}')).toThrow('"hooks" is not an object')
    expect(() => InstallSettings.parse('{"hooks":{"PreToolUse":{}}}')).toThrow("not an array")
  })
  it("treats a missing or blank file as empty", () => {
    expect(InstallSettings.parse(null)).toEqual({ hooks: { PreToolUse: [] } })
    expect(InstallSettings.parse("  \n")).toEqual({ hooks: { PreToolUse: [] } })
  })
})

describe("InstallSettings.remove", () => {
  it("removes the entry 0.6.0 wrote and the containers it leaves empty", () => {
    expect(JSON.parse(InstallSettings.remove(hooked({ model: "x" })).text)).toEqual({ model: "x" })
    expect(InstallSettings.remove(hooked())).toEqual({ text: "{}\n", changed: true })
  })
  it("removes only our hook and keeps every other hook and setting", () => {
    const mixed = JSON.stringify({
      permissions: { allow: ["Bash(ls:*)"] },
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              { type: "command", command: COMMAND, timeout: 30 },
              { type: "command", command: "y" },
            ],
          },
          { matcher: "Edit", hooks: [{ type: "command", command: "x" }] },
        ],
        PostToolUse: [],
      },
    })
    expect(JSON.parse(InstallSettings.remove(mixed).text)).toEqual({
      permissions: { allow: ["Bash(ls:*)"] },
      hooks: {
        PreToolUse: [
          { matcher: "Bash", hooks: [{ type: "command", command: "y" }] },
          { matcher: "Edit", hooks: [{ type: "command", command: "x" }] },
        ],
        PostToolUse: [],
      },
    })
  })
  it("keeps a command that only mentions the script, and a group that was already empty", () => {
    const own = [
      { type: "command", command: `${COMMAND} && node scripts/own-scan.mjs` },
      {
        type: "command",
        command: "bash scripts/guard.sh # replaces .claude/hooks/commit-hygiene.mjs",
      },
      { type: "prompt", command: COMMAND },
    ]
    const text = JSON.stringify({
      hooks: {
        PreToolUse: [legacy(), { matcher: "Bash", hooks: own }, { matcher: "Write", hooks: [] }],
      },
    })
    expect(JSON.parse(InstallSettings.remove(text).text)).toEqual({
      hooks: {
        PreToolUse: [
          { matcher: "Bash", hooks: own },
          { matcher: "Write", hooks: [] },
        ],
      },
    })
    expect(InstallSettings.mentions(InstallSettings.remove(text).text)).toBe(true)
  })
  it("keeps the file's indent and line endings", () => {
    const tabbed = JSON.stringify({ model: "x", hooks: { PreToolUse: [legacy()] } }, null, "\t")
    const crlf = `${tabbed.split("\n").join("\r\n")}\r\n`
    expect(InstallSettings.remove(crlf).text).toBe('{\r\n\t"model": "x"\r\n}\r\n')
    const four = JSON.stringify({ model: "x", hooks: { PreToolUse: [legacy()] } }, null, 4)
    expect(InstallSettings.remove(four).text).toBe('{\n    "model": "x"\n}\n')
  })
  it("is unchanged when the hook is not there", () => {
    expect(InstallSettings.remove("{}\n")).toEqual({ text: "{}\n", changed: false })
    expect(InstallSettings.remove(null)).toEqual({ text: null, changed: false })
  })
})

describe("InstallSettings.registered and isEmpty", () => {
  it("registered is true only for text that registers the hook", () => {
    expect(InstallSettings.registered(null)).toBe(false)
    expect(InstallSettings.registered("{")).toBe(false)
    expect(InstallSettings.registered("{}")).toBe(false)
    expect(InstallSettings.registered(hooked())).toBe(true)
  })
  it("isEmpty is true only for an empty object or a blank file", () => {
    expect(InstallSettings.isEmpty("{}\n")).toBe(true)
    expect(InstallSettings.isEmpty("  ")).toBe(true)
    expect(InstallSettings.isEmpty(InstallSettings.remove(hooked()).text)).toBe(true)
    expect(InstallSettings.isEmpty('{"model":"x"}')).toBe(false)
    expect(InstallSettings.isEmpty("[]")).toBe(false)
    expect(InstallSettings.isEmpty("{ broken")).toBe(false)
    expect(InstallSettings.isEmpty(null)).toBe(false)
  })
})

describe("InstallSettings shelved hook", () => {
  it("names the hook's file and says in one line why it was removed", () => {
    expect(InstallSettings.HOOK_FILE).toBe("hooks/commit-hygiene.mjs")
    expect(InstallSettings.SCRIPT).toBe(`.claude/${InstallSettings.HOOK_FILE}`)
    expect(InstallSettings.SHELVED).toMatch(/^commit-hygiene hook removed: .*shelved since 0\.6\.1/)
    expect(InstallSettings.SHELVED).not.toContain("\n")
  })
  it("no longer offers a way to add the hook", () => {
    expect(InstallSettings).not.toHaveProperty("merge")
    expect(InstallSettings).not.toHaveProperty("entry")
    expect(InstallSettings).not.toHaveProperty("decide")
  })
})
