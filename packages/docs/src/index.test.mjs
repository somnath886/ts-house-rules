import { describe, expect, it } from "vitest"
import * as barrel from "./index.mjs"

describe("index", () => {
  it("re-exports every public class of the package", () => {
    expect(Object.keys(barrel).sort()).toEqual([
      "DocsBaseline",
      "DocsCli",
      "DocsConfig",
      "DocsExports",
      "DocsFindings",
      "DocsFormat",
      "DocsProfile",
      "DocsRoutes",
      "DocsScope",
      "DocsSections",
      "DocsShapes",
      "DocsTree",
      "HouseDocs",
      "ModuleExports",
      "NextPageExtensions",
    ])
    for (const value of Object.values(barrel)) expect(typeof value).toBe("function")
  })
})
