import path from "node:path"
import { describe, expect, it } from "vitest"
import { HousePaths } from "./paths.mjs"

describe("HousePaths", () => {
  it("makes root-relative POSIX paths", () => {
    const root = path.resolve("/work/repo")
    expect(HousePaths.relative(path.join(root, "src", "a.ts"), root)).toBe("src/a.ts")
    expect(HousePaths.relative("src/b.ts", root)).toBe("src/b.ts")
    expect(HousePaths.relative(path.resolve("/elsewhere/c.ts"), root)).toBe("../../elsewhere/c.ts")
    expect(HousePaths.posix(["a", "b"].join(path.sep))).toBe("a/b")
  })

  it("tells paths outside the root apart", () => {
    expect(HousePaths.outside("../x")).toBe(true)
    expect(HousePaths.outside("..")).toBe(true)
    expect(HousePaths.outside("..x/y")).toBe(false)
    expect(HousePaths.outside("src/a.ts")).toBe(false)
    expect(HousePaths.outside("")).toBe(false)
  })

  it("splits segments without empty or dot parts", () => {
    expect(HousePaths.segments("./a//b/")).toEqual(["a", "b"])
    expect(HousePaths.segments(".")).toEqual([])
  })

  it("matches names against simple globs", () => {
    expect(HousePaths.nameMatches("sentry.client.config.ts", "sentry.*")).toBe(true)
    expect(HousePaths.nameMatches("sentryx.ts", "sentry.*")).toBe(false)
    expect(HousePaths.nameMatches("main.tsx", "main.tsx")).toBe(true)
    expect(HousePaths.nameMatches("main.ts", "main.tsx")).toBe(false)
    expect(HousePaths.nameMatches("a+b.ts", "a+b.*")).toBe(true)
  })

  it("measures the prefix a pattern matches", () => {
    expect(HousePaths.prefixLength(["lib", "server", "a.ts"], ["lib"])).toBe(1)
    expect(HousePaths.prefixLength(["src", "lib", "a.ts"], ["**", "lib"])).toBe(2)
    expect(HousePaths.prefixLength(["src", "a.ts"], ["lib"])).toBe(-1)
    expect(HousePaths.prefixLength([], ["**"])).toBe(0)
    expect(HousePaths.prefixLength(["a"], ["a", "b"])).toBe(-1)
  })

  it("checks containment on segment boundaries with * and **", () => {
    expect(HousePaths.within("packages/core/src/a.ts", "packages")).toBe(true)
    expect(HousePaths.within("packages-old/a.ts", "packages")).toBe(false)
    expect(HousePaths.within("packages/core/src/a.ts", "packages/*/src")).toBe(true)
    expect(HousePaths.within("packages/core/test/a.ts", "packages/*/src")).toBe(false)
    expect(HousePaths.within("src/app/shop", "**/app")).toBe(true)
    expect(HousePaths.within("components/app-shell", "**/app")).toBe(false)
    expect(HousePaths.within("anything/at/all", ".")).toBe(true)
    expect(HousePaths.within("src", "src")).toBe(true)
  })

  it("matches a whole path, not a prefix", () => {
    expect(HousePaths.matches("src", "src")).toBe(true)
    expect(HousePaths.matches("src/lib", "src")).toBe(false)
    expect(HousePaths.matches(".", ".")).toBe(true)
    expect(HousePaths.matches("", ".")).toBe(true)
    expect(HousePaths.matches("src", ".")).toBe(false)
    expect(HousePaths.matches("apps/web", "apps/*")).toBe(true)
    expect(HousePaths.matches("apps/web/src", "apps/*")).toBe(false)
    expect(HousePaths.matches("apps/web/src/app", "**/app")).toBe(true)
    expect(HousePaths.matches("apps/web/src/app/shop", "**/app")).toBe(false)
    expect(HousePaths.matches("a/b/c/app", "a/**/app")).toBe(true)
    expect(HousePaths.matches("a", "a/b")).toBe(false)
    expect(HousePaths.whole(["a", "b"], ["**"])).toBe(true)
    expect(HousePaths.whole([], [])).toBe(true)
  })
})
