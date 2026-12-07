import { describe, expect, it } from "vitest"
import { InstallPrompt } from "./install-prompt.mjs"
import { InstallStacks } from "./install-stacks.mjs"

const conflicts = ["a.md", "b.md", "c.md"].map((path) => ({ path, text: path }))
const manifest = { files: { "a.md": "x" }, kept: {} }
const answers = (...list) => {
  const asked = []
  return {
    asked,
    ask: async (question) => {
      asked.push(question)
      return list.shift()
    },
  }
}

describe("InstallPrompt.resolve", () => {
  it("applies a mode to every conflict without asking", async () => {
    const { ask, asked } = answers()
    const choices = await InstallPrompt.resolve(conflicts, {
      mode: "skip",
      ask,
      diff: () => {},
      log: () => {},
      manifest,
    })
    expect([...choices.values()]).toEqual(["skip", "skip", "skip"])
    expect(asked).toEqual([])
  })
  it("asks per file, shows a diff, ignores bad input, and takes overwrite-all", async () => {
    const { ask } = answers("d", "x", "s", "O")
    const diffs = []
    const lines = []
    const choices = await InstallPrompt.resolve(conflicts, {
      mode: null,
      ask,
      diff: (entry) => diffs.push(entry.path),
      log: (line) => lines.push(line),
      manifest,
    })
    expect(Object.fromEntries(choices)).toEqual({
      "a.md": "skip",
      "b.md": "overwrite",
      "c.md": "overwrite",
    })
    expect(diffs).toEqual(["a.md"])
    expect(lines[0]).toContain("changed here since the last install")
    expect(lines[1]).toContain("not written by an earlier install")
  })
  it("treats the end of input as quit", async () => {
    const { ask } = answers()
    const result = await InstallPrompt.resolve(conflicts, {
      mode: null,
      ask,
      diff: () => {},
      log: () => {},
      manifest,
    })
    expect(result).toBeNull()
    expect(await InstallPrompt.stacks(["next"], { ask, parse: InstallStacks.parse })).toEqual([
      "next",
    ])
  })
  it("returns null on quit", async () => {
    const { ask } = answers("o", "q")
    const result = await InstallPrompt.resolve(conflicts, {
      mode: null,
      ask,
      diff: () => {},
      log: () => {},
      manifest,
    })
    expect(result).toBeNull()
  })
})

describe("InstallPrompt.stacks", () => {
  it("accepts the detected list on Enter", async () => {
    const { ask, asked } = answers("")
    expect(await InstallPrompt.stacks(["vite"], { ask, parse: InstallStacks.parse })).toEqual([
      "vite",
    ])
    expect(asked[0]).toContain("Stacks detected: vite")
  })
  it("asks again after an invalid list", async () => {
    const { ask, asked } = answers("remix", "library next")
    expect(await InstallPrompt.stacks([], { ask, parse: InstallStacks.parse })).toEqual([
      "next",
      "library",
    ])
    expect(asked[0]).toContain("detected: none")
    expect(asked).toHaveLength(2)
  })
})
