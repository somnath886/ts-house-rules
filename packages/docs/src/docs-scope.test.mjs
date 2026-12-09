import { describe, expect, it } from "vitest"
import { DocsConfig } from "./docs-config.mjs"
import { DocsScope } from "./docs-scope.mjs"

const config = DocsConfig.from({
  docs: {
    roots: ["src", "packages"],
    requireDocs: ["src"],
    privateDirs: ["src/local"],
    guides: ["docs"],
    ignore: ["*.config.*", "src/gen/**", "*.stories.tsx"],
  },
})

describe("DocsScope paths", () => {
  it("matches directories on segment boundaries, the empty root matching everything", () => {
    expect(DocsScope.within("packages/core", "packages/core")).toBe(true)
    expect(DocsScope.within("packages/core/x.ts", "packages/core")).toBe(true)
    expect(DocsScope.within("packages/core-extra/x.ts", "packages/core")).toBe(false)
    expect(DocsScope.within("anything/at/all.ts", "")).toBe(true)
  })

  it("answers private, guide, required and standalone questions from the config", () => {
    expect(DocsScope.isPrivate("src/local/x.ts", config)).toBe(true)
    expect(DocsScope.isPrivate("src/locale/x.ts", config)).toBe(false)
    expect(DocsScope.isGuide("docs/intro.md", config)).toBe(true)
    expect(DocsScope.needsDoc("src/a.ts", config)).toBe(true)
    expect(DocsScope.needsDoc("packages/a.ts", config)).toBe(false)
    expect(DocsScope.isStandalone("src/README.md", config)).toBe(true)
    expect(DocsScope.isStandalone("src/a.md", config)).toBe(false)
  })
})

describe("DocsScope files", () => {
  it("classifies sources, tests and declaration files", () => {
    for (const ext of config.extensions) {
      expect(DocsScope.isSource(`a${ext}`, config)).toBe(true)
      expect(DocsScope.isSource(`a.test${ext}`, config)).toBe(false)
      expect(DocsScope.isTest(`a.spec${ext}`, config)).toBe(true)
    }
    expect(DocsScope.isSource("a.d.ts", config)).toBe(false)
    expect(DocsScope.isSource("a.d.mts", config)).toBe(false)
    expect(DocsScope.isSource("a.md", config)).toBe(false)
    expect(DocsScope.isSource("a.json", config)).toBe(false)
    expect(DocsScope.testSuffix("dir/a.test.tsx", config)).toBe(".test.tsx")
    expect(DocsScope.testSuffix("dir/a.tsx", config)).toBe(null)
  })

  it("derives the base name and stem a source, its test and its doc share", () => {
    expect(DocsScope.baseName("x/search-stream.ts", config)).toBe("search-stream")
    expect(DocsScope.baseName("x/search-stream.test.ts", config)).toBe("search-stream")
    expect(DocsScope.baseName("x/Badge.spec.tsx", config)).toBe("Badge")
    expect(DocsScope.baseName("x/scope.md", config)).toBe("scope")
    expect(DocsScope.baseName("x/row.parity.ts", config)).toBe("row.parity")
    expect(DocsScope.stem("src/a/loader.mts", config)).toBe("src/a/loader")
    expect(DocsScope.stem("loader.mts", config)).toBe("loader")
  })

  it("matches ignore globs on the base name, or on the path when they hold a slash", () => {
    expect(DocsScope.ignored("vite.config.ts", config)).toBe(true)
    expect(DocsScope.ignored("apps/web/next.config.mjs", config)).toBe(true)
    expect(DocsScope.ignored("src/gen/deep/a.ts", config)).toBe(true)
    expect(DocsScope.ignored("src/Card.stories.tsx", config)).toBe(true)
    expect(DocsScope.ignored("src/config.ts", config)).toBe(false)
    expect(DocsScope.glob("a?.ts").test("ab.ts")).toBe(true)
    expect(DocsScope.glob("**/x.ts").test("x.ts")).toBe(true)
    expect(DocsScope.glob("**/x.ts").test("a/b/x.ts")).toBe(true)
    expect(DocsScope.glob("a.ts").test("abts")).toBe(false)
  })
})
