import { describe, expect, it } from "vitest"
import { HouseNaming } from "./naming.mjs"
import { HouseSettings } from "./settings.mjs"

const naming = HouseSettings.resolve({
  config: {
    naming: {
      qualifiers: ["harness"],
      reserved: [{ under: "**/app", stems: ["page"] }, { files: ["sentry.*"] }],
      dirPatterns: ["^\\[.+\\]$"],
      generated: [{ under: "**/components/ui", tool: "shadcn" }],
    },
  },
}).naming
const kebabComponents = HouseSettings.resolve({
  config: { naming: { componentCase: "kebab" } },
}).naming

describe("HouseNaming", () => {
  it("splits a file name into base, qualifiers and extension", () => {
    expect(HouseNaming.parts("src/Card.load.test.tsx")).toEqual({
      base: "Card",
      suffixes: ["load", "test"],
      ext: ".tsx",
    })
    expect(HouseNaming.parts("Makefile")).toEqual({ base: "Makefile", suffixes: [], ext: "" })
  })

  it("classifies code, tests and configs", () => {
    expect(HouseNaming.isCode("a.mts")).toBe(true)
    expect(HouseNaming.isCode("a.md")).toBe(false)
    expect(HouseNaming.isTest("a.load.test.ts")).toBe(true)
    expect(HouseNaming.isConfig("vite.config.ts")).toBe(true)
    expect(HouseNaming.isConfig("config.ts")).toBe(false)
  })

  it("reserves stems under a folder and file globs anywhere", () => {
    expect(HouseNaming.isReserved("app/shop/page.tsx", naming)).toBe(true)
    expect(HouseNaming.isReserved("src/app/page.tsx", naming)).toBe(true)
    expect(HouseNaming.isReserved("components/page.tsx", naming)).toBe(false)
    expect(HouseNaming.isReserved("sentry.edge.config.ts", naming)).toBe(true)
    expect(HouseNaming.isReserved("lib/index.ts", naming)).toBe(true)
  })

  it("reserves under several folders, or only directly in the folders named by at", () => {
    const strict = {
      ...naming,
      reserved: [
        { under: ["app", "src/app"], stems: ["page"] },
        { at: [".", "src"], files: ["proxy.*"] },
        { under: "packages/*/app", at: "tools", stems: ["route"] },
      ],
    }
    expect(HouseNaming.isReserved("app/shop/page.tsx", strict)).toBe(true)
    expect(HouseNaming.isReserved("src/app/page.tsx", strict)).toBe(true)
    expect(HouseNaming.isReserved("components/shell/app/page.tsx", strict)).toBe(false)
    expect(HouseNaming.isReserved("proxy.ts", strict)).toBe(true)
    expect(HouseNaming.isReserved("src/proxy.ts", strict)).toBe(true)
    expect(HouseNaming.isReserved("src/lib/proxy.ts", strict)).toBe(false)
    expect(HouseNaming.isReserved("components/home/proxy.tsx", strict)).toBe(false)
    expect(HouseNaming.isReserved("packages/web/app/api/route.ts", strict)).toBe(true)
    expect(HouseNaming.isReserved("tools/route.ts", strict)).toBe(true)
    expect(HouseNaming.isReserved("tools/deep/route.ts", strict)).toBe(false)
    expect(HouseNaming.fileProblem("components/home/proxy.tsx", true, strict)).toBe("pascal")
    expect(HouseNaming.fileProblem("components/shell/app/page.tsx", true, strict)).toBe("pascal")
    expect(HouseNaming.patterns(undefined)).toEqual([])
    expect(HouseNaming.patterns("app")).toEqual(["app"])
    expect(HouseNaming.placed("anywhere/at/all", { stems: ["index"] })).toBe(true)
  })

  it("reserves an entry file only while it exports no component", () => {
    const entry = { ...naming, reserved: [{ files: ["main.tsx"], entry: true }] }
    expect(HouseNaming.isReserved("src/main.tsx", entry)).toBe(true)
    expect(HouseNaming.isReserved("src/main.tsx", entry, true)).toBe(false)
    expect(HouseNaming.isReserved("app/page.tsx", naming, true)).toBe(true)
    expect(HouseNaming.fileProblem("src/main.tsx", false, entry)).toBe(null)
    expect(HouseNaming.fileProblem("src/main.tsx", true, entry)).toBe("pascal")
  })

  it("accepts kebab directories and the configured exceptions", () => {
    expect(HouseNaming.dirOk("order-history", naming)).toBe(true)
    expect(HouseNaming.dirOk("[slug]", naming)).toBe(true)
    expect(HouseNaming.dirOk("__snapshots__", naming)).toBe(true)
    expect(HouseNaming.dirOk("OrderHistory", naming)).toBe(false)
    expect(HouseNaming.badDirs("src/Order_History/[slug]/x.ts", naming)).toEqual(["Order_History"])
    expect(HouseNaming.badDirs("x.ts", naming)).toEqual([])
  })

  it("decides the problem with a file name", () => {
    expect(HouseNaming.fileProblem("src/Card.tsx", true, naming)).toBeNull()
    expect(HouseNaming.fileProblem("src/card.tsx", true, naming)).toBe("pascal")
    expect(HouseNaming.fileProblem("src/useThing.ts", false, naming)).toBe("kebab")
    expect(HouseNaming.fileProblem("src/use-thing.ts", false, naming)).toBeNull()
    expect(HouseNaming.fileProblem("src/form.css.ts", false, naming)).toBe("suffix")
    expect(HouseNaming.fileProblem("src/form.harness.ts", false, naming)).toBeNull()
    expect(HouseNaming.fileProblem("src/Card.load.test.tsx", false, naming)).toBeNull()
    expect(HouseNaming.fileProblem("src/Card.Load.test.tsx", false, naming)).toBe("suffix")
    expect(HouseNaming.fileProblem("src/Card_x.test.tsx", false, naming)).toBe("case")
    expect(HouseNaming.fileProblem("src/use_x.md", false, naming)).toBe("case")
    expect(HouseNaming.fileProblem("README.md", false, naming)).toBeNull()
    expect(HouseNaming.fileProblem("vitest.config.mts", false, naming)).toBeNull()
    expect(HouseNaming.fileProblem("Vitest.config.mts", false, naming)).toBe("kebab")
    expect(HouseNaming.fileProblem("app/page.tsx", true, naming)).toBeNull()
    expect(HouseNaming.fileProblem("src/card.tsx", true, kebabComponents)).toBeNull()
    expect(HouseNaming.fileProblem("src/Card.tsx", true, kebabComponents)).toBe("kebab")
  })

  it("converts names between cases", () => {
    expect(HouseNaming.kebab("useThing")).toBe("use-thing")
    expect(HouseNaming.kebab("HTTPServer")).toBe("http-server")
    expect(HouseNaming.kebab("snake_case name")).toBe("snake-case-name")
    expect(HouseNaming.pascal("dropdown-menu")).toBe("DropdownMenu")
    expect(HouseNaming.pascal("snake_case")).toBe("SnakeCase")
  })

  it("proposes the renamed file, keeping qualifiers and extension", () => {
    expect(HouseNaming.renamed("components/ui/dropdown-menu.tsx", "pascal")).toBe(
      "DropdownMenu.tsx",
    )
    expect(HouseNaming.renamed("src/useThing.harness.ts", "kebab")).toBe("use-thing.harness.ts")
  })

  it("names the tool that generates kebab files in a folder", () => {
    expect(HouseNaming.generatedBy("components/ui/button.tsx", naming)).toBe("shadcn")
    expect(HouseNaming.generatedBy("src/components/ui/button.tsx", naming)).toBe("shadcn")
    expect(HouseNaming.generatedBy("components/home/button.tsx", naming)).toBeNull()
  })
})
