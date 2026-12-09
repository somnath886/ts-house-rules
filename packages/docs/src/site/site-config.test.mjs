import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { describe, expect, it } from "vitest"
import { SiteConfig } from "./site-config.mjs"

describe("SiteConfig.normalize", () => {
  it("fills the defaults: one tree, no packages, the shared chip tones", () => {
    const site = SiteConfig.normalize(undefined)
    expect(site).toMatchObject({
      name: null,
      out: "docs-site",
      sourceBase: null,
      packages: [],
      linkRoots: [],
      requiredDirs: [],
      coverageNote: null,
      checkCommand: "house-docs check",
    })
    expect(site.tones.map(([pattern, tone]) => [pattern.source, pattern.flags, tone])[0]).toEqual([
      "server|node|route",
      "i",
      "amber",
    ])
    expect(site.tones).toHaveLength(5)
  })

  it("cleans paths and compiles tone patterns", () => {
    const site = SiteConfig.normalize({
      name: "Kit",
      packages: ["./packages/*", "apps/playground/"],
      linkRoots: ["public"],
      tones: [
        ["worker", "amber"],
        [/^ui$/, "blue"],
      ],
    })
    expect(site.packages).toEqual(["packages/*", "apps/playground"])
    expect(site.linkRoots).toEqual(["public"])
    expect(site.tones[0][0].test("Worker")).toBe(true)
    expect(site.tones[1]).toEqual([/^ui$/, "blue"])
  })

  it("refuses unknown keys and wrong shapes, naming the key", () => {
    expect(() => SiteConfig.normalize([], "x.mjs")).toThrow("x.mjs: `docs.site` must be an object")
    expect(() => SiteConfig.normalize({ nam: "x" })).toThrow("unknown key `docs.site.nam`")
    expect(() => SiteConfig.normalize({ name: "" })).toThrow(/`docs.site.name` must be a non-empty/)
    expect(() => SiteConfig.normalize({ out: null })).toThrow(/`docs.site.out`/)
    expect(() => SiteConfig.normalize({ packages: "packages/*" })).toThrow(/array of non-empty/)
    expect(() => SiteConfig.normalize({ tones: [["x", "pink"]] })).toThrow(/a tone is one of/)
    expect(() => SiteConfig.normalize({ tones: [["x"]] })).toThrow(/pairs/)
    expect(() => SiteConfig.normalize({ tones: "x" })).toThrow(/pairs/)
    expect(() => SiteConfig.normalize({ tones: [[1, "blue"]] })).toThrow(/pairs/)
  })

  it("validates every packages entry, out and sourceBase, naming the key and the entry", () => {
    const bad = (site) => () => SiteConfig.normalize(site, "x.mjs")
    expect(bad({ packages: "packages/*" })).toThrow(
      "x.mjs: `docs.site.packages` must be an array of non-empty strings",
    )
    expect(bad({ packages: ["packages/*", ""] })).toThrow("`docs.site.packages` must be an array")
    expect(bad({ packages: ["packages/web", "packages/**"] })).toThrow(
      'x.mjs: `docs.site.packages[1]` ("packages/**") is a package folder (packages/web) or ' +
        "every folder of one (packages/*); no other glob",
    )
    expect(bad({ packages: ["pkg-*/x"] })).toThrow("`docs.site.packages[0]`")
    expect(bad({ packages: ["../elsewhere"] })).toThrow(
      'x.mjs: `docs.site.packages[0]` ("../elsewhere") must be a folder inside the root',
    )
    expect(bad({ packages: ["/abs/pkg"] })).toThrow("`docs.site.packages[0]`")
    expect(bad({ packages: ["packages/*", "./packages/*"] })).toThrow(
      "x.mjs: `docs.site.packages` lists one entry twice",
    )
    expect(bad({ linkRoots: ["."] })).toThrow("`docs.site.linkRoots[0]`")
    expect(bad({ out: "." })).toThrow('x.mjs: `docs.site.out` (".") must be a folder inside')
    expect(bad({ out: "../site" })).toThrow("`docs.site.out`")
    expect(bad({ sourceBase: "host/blob" })).toThrow(
      'x.mjs: `docs.site.sourceBase` ("host/blob") must be a URL',
    )
    expect(
      SiteConfig.normalize({ out: "./site/", sourceBase: "https://h.example/b" }),
    ).toMatchObject({ out: "site", sourceBase: "https://h.example/b" })
  })

  it("is validated by the check's config loader too", async () => {
    const { DocsConfig } = await import("../docs-config.mjs")
    expect(() => DocsConfig.from({ docs: { site: { packages: ["a/**"] } } }, "h.mjs")).toThrow(
      "h.mjs: `docs.site.packages[0]`",
    )
    expect(DocsConfig.from({ docs: {} }).site.packages).toEqual([])
  })
})

describe("SiteConfig.resolve", () => {
  it("names the site from the config, else package.json, else the folder", () => {
    const root = mkdtempSync(join(tmpdir(), "site-config-"))
    try {
      const site = SiteConfig.normalize({})
      expect(SiteConfig.resolve(root, site).name).toBe(basename(root))
      writeFileSync(join(root, "package.json"), '{ "name": "from-manifest" }')
      expect(SiteConfig.manifestName(root)).toBe("from-manifest")
      expect(SiteConfig.resolve(root, site).name).toBe("from-manifest")
      expect(SiteConfig.resolve(root, { ...site, name: "Given" }).name).toBe("Given")
      writeFileSync(join(root, "package.json"), "{}")
      expect(SiteConfig.manifestName(root)).toBeNull()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
