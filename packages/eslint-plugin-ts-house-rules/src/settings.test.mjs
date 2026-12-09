import { describe, expect, it } from "vitest"
import { HouseSettings, defineHouseConfig } from "./settings.mjs"

describe("HouseSettings", () => {
  it("defaults to src as the code and tested root", () => {
    const settings = HouseSettings.resolve()
    expect(settings.roots).toEqual(["src"])
    expect(settings.testedRoots).toEqual(["src"])
    expect(settings.testExtensions).toContain(".test.ts")
    expect(settings.naming.componentCase).toBe("pascal")
    expect(settings.naming.dirRegexes[0].test("__snapshots__")).toBe(true)
    expect(settings.libLayout).toBeNull()
    expect(settings.suppressionPrefix).toBe("house/")
  })

  it("concatenates preset layers in a fixed order whatever the key order", () => {
    const layers = {
      shadcn: { roots: ["components"], naming: { qualifiers: ["stories"] } },
      next: { roots: ["app"], naming: { qualifiers: ["harness"] } },
    }
    const settings = HouseSettings.resolve({ layers })
    expect(settings.roots).toEqual(["app", "components"])
    expect(settings.naming.qualifiers).toEqual(["test", "d", "harness", "stories"])
  })

  it("lets the config replace roots and add to every other list", () => {
    const settings = HouseSettings.resolve({
      layers: { next: { roots: ["app", "lib"], privateDirs: ["scripts/local"] } },
      config: { roots: ["lib"], privateDirs: ["generated"], testExtensions: [".test.ts"] },
    })
    expect(settings.roots).toEqual(["lib"])
    expect(settings.privateDirs).toEqual(["scripts/local", "generated"])
    expect(settings.testExtensions).toEqual([".test.ts"])
  })

  it("lets the config or a rule's options replace skipDirs, preset additions included", () => {
    const layers = { next: { skipDirs: [".next", "out"] } }
    expect(HouseSettings.resolve({ layers }).skipDirs).toEqual([
      "node_modules",
      "dist",
      "build",
      "coverage",
      "__snapshots__",
      ".next",
      "out",
    ])
    const config = { skipDirs: ["node_modules", "__snapshots__"] }
    expect(HouseSettings.resolve({ layers, config }).skipDirs).toEqual([
      "node_modules",
      "__snapshots__",
    ])
    expect(HouseSettings.resolve({ layers, config: { skipDirs: [] } }).skipDirs).toEqual([])
    expect(
      HouseSettings.resolve({ layers, config, options: { skipDirs: ["generated"] } }).skipDirs,
    ).toEqual(["generated"])
  })

  it("defaults the comment roots to the final roots and lets the config set them apart", () => {
    expect(HouseSettings.resolve().commentRoots).toEqual(["src"])
    expect(HouseSettings.resolve({ config: { roots: ["lib"] } }).commentRoots).toEqual(["lib"])
    expect(
      HouseSettings.resolve({ config: { roots: ["lib"] }, options: { roots: ["app"] } })
        .commentRoots,
    ).toEqual(["app"])
    const apart = HouseSettings.resolve({
      layers: { next: { roots: ["app", "lib"] } },
      config: { commentRoots: ["lib/core"] },
      options: { roots: ["app"] },
    })
    expect(apart.roots).toEqual(["app"])
    expect(apart.commentRoots).toEqual(["lib/core"])
    expect(HouseSettings.resolve({ config: { commentRoots: [] } }).commentRoots).toEqual([])
  })

  it("replaces only the naming lists named in naming.replace", () => {
    const layers = {
      next: {
        naming: {
          reserved: [{ under: "**/app", stems: ["page"] }],
          dirPatterns: ["^\\[.+\\]$"],
          qualifiers: ["harness"],
        },
      },
    }
    const added = HouseSettings.resolve({
      layers,
      config: { naming: { reserved: [{ files: ["x.ts"] }], dirPatterns: ["^__[a-z]+__$"] } },
    }).naming
    expect(added.reserved).toHaveLength(3)
    expect(added.dirPatterns).toHaveLength(3)
    const replaced = HouseSettings.resolve({
      layers,
      config: {
        naming: {
          replace: ["reserved", "dirPatterns"],
          reserved: [{ under: ["app", "src/app"], stems: ["page"] }],
          dirPatterns: ["^__[a-z]+__$"],
          qualifiers: ["parity"],
        },
      },
    }).naming
    expect(replaced.reserved).toEqual([{ under: ["app", "src/app"], stems: ["page"] }])
    expect(replaced.dirPatterns).toEqual(["^__[a-z]+__$"])
    expect(replaced.dirRegexes.map((regex) => regex.test("__fixtures-2__"))).toEqual([false])
    expect(replaced.qualifiers).toEqual(["test", "d", "harness", "parity"])
    const cleared = HouseSettings.resolve({
      layers,
      config: { naming: { replace: ["reserved"] } },
      options: { naming: { reserved: [{ stems: ["index"] }] } },
    }).naming
    expect(cleared.reserved).toEqual([{ stems: ["index"] }])
    expect(HouseSettings.apply({ naming: { reserved: [1] } }, { naming: { replace: 1 } })).toEqual({
      naming: { reserved: [1], replace: 1 },
    })
  })

  it("refuses rule options the house config would refuse", () => {
    expect(() => HouseSettings.resolve({ options: { orphanTests: "nope" } })).toThrow(
      'house rule options: "orphanTests" is one of "free", "listed", "exact"',
    )
    expect(() => HouseSettings.resolve({ options: { naming: { replace: ["nope"] } } })).toThrow(
      'house rule options: "naming.replace" lists any of "qualifiers", "reserved", "dirPatterns", "generated"',
    )
    expect(() => HouseSettings.resolve({ options: { naming: { replace: "reserved" } } })).toThrow(
      '"naming.replace"',
    )
    expect(() => HouseSettings.resolve({ options: { naming: { casing: "x" } } })).toThrow(
      'house rule options: unknown key "naming.casing"',
    )
    expect(() => HouseSettings.resolve({ options: { naming: [] } })).toThrow(
      'house rule options: "naming" must be an object',
    )
    expect(() => HouseSettings.resolve({ options: { docs: {} } })).toThrow(
      'house rule options: unknown key "docs"',
    )
    expect(() => HouseSettings.options([])).toThrow("house rule options: expected an object")
    const options = { orphanTests: "exact", naming: { replace: ["qualifiers"], qualifiers: [] } }
    expect(HouseSettings.options(options)).toBe(options)
    expect(HouseSettings.resolve({ options }).naming.qualifiers).toEqual([])
    expect(HouseSettings.validate({ a: 1 }, "x", ["a"])).toEqual({ a: 1 })
    expect(() => HouseSettings.validate({ b: 1 }, "x", ["a"])).toThrow('x: unknown key "b"')
  })

  it("resolves the orphan test mode and the suppressible rules", () => {
    expect(HouseSettings.resolve().orphanTests).toBe("free")
    expect(HouseSettings.resolve({ config: { orphanTests: "exact" } }).orphanTests).toBe("exact")
    expect(HouseSettings.resolve({ options: { orphanTests: "listed" } }).orphanTests).toBe("listed")
    expect(HouseSettings.resolve().suppressible).toEqual(["house/no-raw-html"])
    expect(HouseSettings.resolve({ config: { suppressible: [] } }).suppressible).toEqual([])
  })

  it("takes the suppression prefix as a string or a list, and the last layer's list stands alone", () => {
    expect(HouseSettings.resolve().suppressionPrefix).toBe("house/")
    expect(
      HouseSettings.resolve({ config: { suppressionPrefix: "acme/" } }).suppressionPrefix,
    ).toBe("acme/")
    const both = ["house/", "extra/"]
    expect(
      HouseSettings.resolve({ config: { suppressionPrefix: both } }).suppressionPrefix,
    ).toEqual(both)
    expect(
      HouseSettings.resolve({
        config: { suppressionPrefix: both },
        options: { suppressionPrefix: ["extra/"] },
      }).suppressionPrefix,
    ).toEqual(["extra/"])
    expect(
      HouseSettings.resolve({
        config: { suppressionPrefix: both },
        options: { suppressionPrefix: [] },
      }).suppressionPrefix,
    ).toEqual([])
    expect(
      HouseSettings.resolve({
        config: { suppressionPrefix: both },
        options: { suppressionPrefix: "x/" },
      }).suppressionPrefix,
    ).toBe("x/")
    expect(HouseSettings.resolve({ config: { suppressionPrefix: "" } }).suppressionPrefix).toBe("")
    const extra = HouseSettings.resolve({
      config: { suppressionPrefix: both, suppressible: ["house/no-raw-html", "extra/print-safe"] },
    })
    expect(extra.suppressible).toEqual(["house/no-raw-html", "extra/print-safe"])
  })

  it("refuses a suppression prefix that is not a string or a list of strings", () => {
    const message = '"suppressionPrefix" is a string or a list of strings'
    for (const suppressionPrefix of [7, null, true, {}, [1], ["house/", null], [["extra/"]]]) {
      expect(() => defineHouseConfig({ suppressionPrefix })).toThrow(`house config: ${message}`)
      expect(() => HouseSettings.resolve({ options: { suppressionPrefix } })).toThrow(
        `house rule options: ${message}`,
      )
    }
    for (const suppressionPrefix of ["house/", "", [], [""], ["house/", "extra/"]]) {
      expect(defineHouseConfig({ suppressionPrefix }).suppressionPrefix).toBe(suppressionPrefix)
    }
  })

  it("lets the config replace the private folders", () => {
    const settings = HouseSettings.resolve({
      layers: { next: { privateFolders: [{ pattern: "^_" }] } },
      config: { privateFolders: [] },
    })
    expect(settings.privateFolders).toEqual([])
  })

  it("applies rule options last", () => {
    const settings = HouseSettings.resolve({
      config: { root: "/one", suppressionPrefix: "acme/" },
      options: { root: "/two" },
    })
    expect(settings.root).toBe("/two")
    expect(settings.suppressionPrefix).toBe("acme/")
  })

  it("enables the lib layout only with a dir and layers, and lets false switch it off", () => {
    const layers = { next: { libLayout: { dir: "lib", layers: { shared: ["shared"] } } } }
    expect(HouseSettings.resolve({ layers }).libLayout).toEqual({
      dir: "lib",
      layers: { shared: ["shared"] },
      allow: [],
    })
    const allowOnly = { shadcn: { libLayout: { allow: ["utils.ts"] } } }
    expect(HouseSettings.resolve({ layers: allowOnly }).libLayout).toBeNull()
    expect(HouseSettings.resolve({ layers, config: { libLayout: false } }).libLayout).toBeNull()
  })

  it("compiles private folder patterns", () => {
    const settings = HouseSettings.resolve({
      config: { privateFolders: [{ pattern: "^_", under: "app" }] },
    })
    expect(settings.privateFolders[0].regex.test("_parts")).toBe(true)
  })

  it("caches identical inputs", () => {
    const input = { config: { roots: ["cached"] } }
    expect(HouseSettings.resolve(input)).toBe(HouseSettings.resolve(input))
  })

  it("merges plain objects deeply and keeps unknown layer names last", () => {
    expect(HouseSettings.merge({ a: { b: 1 } }, { a: { c: 2 }, d: undefined })).toEqual({
      a: { b: 1, c: 2 },
    })
    expect(HouseSettings.unique([{ a: 1 }, { a: 1 }, 2])).toEqual([{ a: 1 }, 2])
    expect(HouseSettings.rank("zzz")).toBe(HouseSettings.LAYER_ORDER.length)
    expect(HouseSettings.layered({ zzz: { roots: ["z"] }, base: {} }).roots).toEqual(["z"])
  })

  it("accepts the docs and commitHygiene keys and keeps them out of the settings", () => {
    const config = defineHouseConfig({
      roots: ["lib"],
      docs: { roots: ["docs"], anything: { goes: true } },
      commitHygiene: { blocked: [".env"] },
    })
    expect(HouseSettings.own(config)).toEqual({ roots: ["lib"] })
    const settings = HouseSettings.resolve({ config })
    expect(settings.roots).toEqual(["lib"])
    expect(settings.docs).toBeUndefined()
    expect(settings.commitHygiene).toBeUndefined()
  })

  it("validates a config and returns it unchanged", () => {
    const config = { presets: ["next"], naming: { qualifiers: ["stories"] } }
    expect(defineHouseConfig(config)).toBe(config)
    expect(() => defineHouseConfig(null)).toThrow("house config: expected an object")
    expect(() => defineHouseConfig({ rots: [] })).toThrow('house config: unknown key "rots"')
    expect(() => defineHouseConfig({ naming: [] })).toThrow('"naming" must be an object')
    expect(() => defineHouseConfig({ naming: { case: "x" } })).toThrow('unknown key "naming.case"')
    expect(() => defineHouseConfig({ naming: { replace: ["componentCase"] } })).toThrow(
      '"naming.replace" lists any of "qualifiers", "reserved", "dirPatterns", "generated"',
    )
    expect(() => defineHouseConfig({ naming: { replace: "reserved" } })).toThrow('"naming.replace"')
    expect(() => defineHouseConfig({ orphanTests: "strict" })).toThrow(
      '"orphanTests" is one of "free", "listed", "exact"',
    )
    const strict = {
      skipDirs: [],
      commentRoots: ["src/core"],
      orphanTests: "exact",
      suppressible: [],
      naming: { replace: ["reserved"], reserved: [] },
    }
    expect(defineHouseConfig(strict)).toBe(strict)
  })
})
