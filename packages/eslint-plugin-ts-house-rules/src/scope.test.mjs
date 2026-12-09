import path from "node:path"
import { describe, expect, it } from "vitest"
import { HouseScope } from "./scope.mjs"
import { HouseSettings } from "./settings.mjs"

const root = path.resolve("/work/repo")
const at = (rel) => path.join(root, rel)
const settings = HouseSettings.resolve({
  config: {
    roots: ["packages", "tools"],
    testedRoots: ["packages/*/src"],
    privateDirs: ["tools/local"],
    testExtensions: [".test.ts", ".test.mjs"],
  },
})

describe("HouseScope", () => {
  it("classifies tests, declarations, sources and code", () => {
    expect(HouseScope.isTest("a.test.tsx")).toBe(true)
    expect(HouseScope.isTest("a.ts")).toBe(false)
    expect(HouseScope.isDeclaration("env.d.ts")).toBe(true)
    expect(HouseScope.isDeclaration("env.d.mts")).toBe(true)
    expect(HouseScope.isSource("a.cjs")).toBe(true)
    expect(HouseScope.isSource("env.d.ts")).toBe(false)
    expect(HouseScope.isSource("a.test.ts")).toBe(false)
    expect(HouseScope.isSource("a.md")).toBe(false)
    expect(HouseScope.isCode("a.test.js")).toBe(true)
    expect(HouseScope.isCode("a.json")).toBe(false)
  })

  it("takes the base name shared by source, doc and test", () => {
    expect(HouseScope.baseName("src/stream-reader.test.ts")).toBe("stream-reader")
    expect(HouseScope.baseName("src/Card.tsx")).toBe("Card")
    expect(HouseScope.baseName("src/Card.load.test.tsx")).toBe("Card.load")
  })

  it("lists the sibling doc and the runnable test names", () => {
    expect(HouseScope.siblings(at("packages/core/src/a.ts"), settings)).toEqual({
      doc: at("packages/core/src/a.md"),
      tests: [at("packages/core/src/a.test.ts"), at("packages/core/src/a.test.mjs")],
    })
  })

  it("keeps skipped, private and outside paths out of the tree", () => {
    expect(HouseScope.inTree("packages/core/src/a.ts", settings)).toBe(true)
    expect(HouseScope.inTree("packages/core/node_modules/x/a.ts", settings)).toBe(false)
    expect(HouseScope.inTree("packages/core/dist/a.js", settings)).toBe(false)
    expect(HouseScope.inTree("tools/local/a.mjs", settings)).toBe(false)
    expect(HouseScope.inTree("../other/a.ts", settings)).toBe(false)
    expect(HouseScope.inTree("vendor/a.ts", settings)).toBe(true)
  })

  it("limits the roots", () => {
    expect(HouseScope.inRoots("tools/build.mjs", settings)).toBe(true)
    expect(HouseScope.inRoots("vendor/a.ts", settings)).toBe(false)
    expect(HouseScope.inRoots("packages-old/a.ts", settings)).toBe(false)
  })

  it("scopes comments to the comment roots, which default to the roots", () => {
    expect(settings.commentRoots).toEqual(["packages", "tools"])
    expect(HouseScope.inCommentRoots("tools/build.mjs", settings)).toBe(true)
    expect(HouseScope.inCommentScope(at("tools/build.mjs"), root, settings)).toBe(true)
    const narrow = HouseSettings.resolve({
      config: {
        roots: ["packages", "tools"],
        commentRoots: ["packages/*/src", "vendor"],
        privateDirs: ["vendor/local"],
      },
    })
    expect(HouseScope.inCommentRoots("packages/core/src/a.ts", narrow)).toBe(true)
    expect(HouseScope.inCommentRoots("packages/core/scripts/a.ts", narrow)).toBe(false)
    expect(HouseScope.inCommentRoots("tools/build.mjs", narrow)).toBe(false)
    expect(HouseScope.inCommentRoots("vendor/a.ts", narrow)).toBe(true)
    expect(HouseScope.inCommentRoots("vendor/local/a.ts", narrow)).toBe(false)
    expect(HouseScope.inCommentRoots("packages/core/src/coverage/a.ts", narrow)).toBe(false)
    expect(HouseScope.inCommentScope(at("packages/core/src/a.md"), root, narrow)).toBe(false)
    expect(HouseScope.inCommentScope(at("vendor/a.test.ts"), root, narrow)).toBe(true)
    expect(HouseScope.inRoots("vendor/a.ts", narrow)).toBe(false)
  })

  it("checks a folder named like build output once the config's skipDirs leaves it out", () => {
    const tracked = HouseSettings.resolve({
      config: { roots: ["packages"], skipDirs: ["node_modules"] },
    })
    expect(HouseScope.inTree("packages/core/src/coverage/a.ts", settings)).toBe(false)
    expect(HouseScope.inTree("packages/core/src/coverage/a.ts", tracked)).toBe(true)
    expect(HouseScope.inRoots("packages/core/build/a.ts", tracked)).toBe(true)
    expect(HouseScope.inTree("packages/core/node_modules/x/a.ts", tracked)).toBe(false)
  })

  it("puts code files of the roots in scope and the tested roots under test", () => {
    expect(HouseScope.inScope(at("packages/core/src/a.ts"), root, settings)).toBe(true)
    expect(HouseScope.inScope(at("packages/core/src/a.md"), root, settings)).toBe(false)
    expect(HouseScope.inScope(at("vendor/a.ts"), root, settings)).toBe(false)
    expect(HouseScope.isTested(at("packages/core/src/a.ts"), root, settings)).toBe(true)
    expect(HouseScope.isTested(at("packages/core/scripts/a.ts"), root, settings)).toBe(false)
    expect(HouseScope.isTested(at("tools/build.mjs"), root, settings)).toBe(false)
    expect(HouseScope.isTested(at("vendor/a.ts"), root, settings)).toBe(false)
  })
})
