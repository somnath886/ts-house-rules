import { describe, expect, it } from "vitest"
import { InstallNode } from "./install-node.mjs"

describe("InstallNode.problem", () => {
  it("accepts the minimum and anything newer, this Node included", () => {
    expect(InstallNode.problem(`${InstallNode.MIN}.0.0`)).toBeNull()
    expect(InstallNode.problem("24.19.0")).toBeNull()
    expect(InstallNode.problem(process.versions.node)).toBeNull()
  })
  it("names the minimum and the running version for an older or unreadable one", () => {
    expect(InstallNode.problem("17.9.1")).toBe(
      "ts-house-rules needs Node 18 or later; this is Node 17.9.1. Nothing was read or written. " +
        "Switch to a newer Node and run it again.",
    )
    expect(InstallNode.problem("9.11.2")).toMatch(/this is Node 9\.11\.2/)
    expect(InstallNode.problem("unknown")).toMatch(/needs Node 18 or later/)
  })
})
