import { describe, expect, it } from "vitest"
import * as barrel from "./index.mjs"

describe("index", () => {
  it("re-exports every public class of the package", () => {
    expect(Object.keys(barrel).sort()).toEqual([
      "DocsBaseline",
      "DocsCheck",
      "DocsCli",
      "DocsConfig",
      "DocsExports",
      "DocsFormat",
      "DocsScope",
      "DocsSections",
      "DocsShapes",
      "DocsTree",
      "ModuleExports",
    ])
    for (const value of Object.values(barrel)) expect(typeof value).toBe("function")
  })
})
