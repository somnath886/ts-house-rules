import { describe, expect, it } from "vitest"
import * as barrel from "./index.mjs"

describe("site index", () => {
  it("re-exports every class of the site generator", () => {
    expect(Object.keys(barrel).sort()).toEqual([
      "SiteBuild",
      "SiteCli",
      "SiteClient",
      "SiteConfig",
      "SiteHtml",
      "SiteLinks",
      "SiteMarkdown",
      "SiteStyle",
      "SiteTree",
    ])
  })
})
