import { describe, expect, it } from "vitest"
import { DocsConfig } from "./docs-config.mjs"
import { DocsRoutes } from "./docs-routes.mjs"

const nested = DocsRoutes.normalize({ under: ["**/app"] })
const rooted = DocsRoutes.normalize({ under: ["app"] })

describe("DocsRoutes.normalize", () => {
  it("defaults to no route folders and the App Router stems", () => {
    expect(DocsRoutes.normalize(undefined)).toEqual({ under: [], stems: DocsRoutes.STEMS })
    expect(DocsRoutes.STEMS).toHaveLength(19)
    expect(DocsConfig.from({}).routes.under).toEqual([])
    expect(DocsRoutes.normalize({ under: ["src/routes"], stems: ["index"] })).toEqual({
      under: ["src/routes"],
      stems: ["index"],
    })
  })

  it("refuses unknown keys and wrong shapes", () => {
    expect(() => DocsRoutes.normalize([], "x.mjs")).toThrow(
      "x.mjs: `docs.routes` must be an object",
    )
    expect(() => DocsRoutes.normalize({ unde: [] })).toThrow("unknown key `docs.routes.unde`")
    expect(() => DocsRoutes.normalize({ under: "app" })).toThrow(/`docs.routes.under` must be/)
    expect(() => DocsRoutes.normalize({ stems: [""] })).toThrow(/`docs.routes.stems` must be/)
  })
})

describe("DocsRoutes.title", () => {
  it("titles a route file with its route under any folder the patterns match", () => {
    const app = "apps/playground/src/app"
    expect(DocsRoutes.title(`${app}/api/user/balance/route.ts`, nested)).toBe(
      "api/user/balance · route.ts",
    )
    expect(DocsRoutes.title(`${app}/gallery/page.tsx`, nested)).toBe("gallery · page.tsx")
    expect(DocsRoutes.title(`${app}/page.tsx`, nested)).toBe("/ · page.tsx")
    expect(DocsRoutes.title("app/layout.tsx", nested)).toBe("/ · layout.tsx")
    expect(DocsRoutes.title(`${app}/login/_components/LoginForm.tsx`, nested)).toBe("LoginForm.tsx")
    expect(DocsRoutes.title("apps/playground/src/page.tsx", nested)).toBe("page.tsx")
    expect(DocsRoutes.title("packages/core/src/page.ts", nested)).toBe("page.ts")
  })

  it("matches only the repo's own app folder for a plain pattern, and nothing by default", () => {
    expect(DocsRoutes.title("app/api/face/scan/route.ts", rooted)).toBe("api/face/scan · route.ts")
    expect(DocsRoutes.title("app/[id]/(group)/page.tsx", rooted)).toBe("[id]/(group) · page.tsx")
    expect(DocsRoutes.title("lib/app/page.tsx", rooted)).toBe("page.tsx")
    expect(DocsRoutes.title("app/page.tsx", DocsRoutes.normalize({}))).toBe("page.tsx")
    expect(DocsRoutes.base("app/a/b/page.tsx", rooted)).toBe(1)
    expect(DocsRoutes.base("lib/page.tsx", rooted)).toBe(-1)
    expect(DocsRoutes.isRouteFile("app/page.md", rooted)).toBe(true)
    expect(DocsRoutes.isRouteFile("app/pages.md", rooted)).toBe(false)
  })
})
