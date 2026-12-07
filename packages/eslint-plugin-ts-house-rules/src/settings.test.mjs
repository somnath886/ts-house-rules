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
      layers: { next: { roots: ["app", "lib"], skipDirs: [".next"] } },
      config: { roots: ["lib"], skipDirs: ["generated"], testExtensions: [".test.ts"] },
    })
    expect(settings.roots).toEqual(["lib"])
    expect(settings.skipDirs).toEqual(expect.arrayContaining([".next", "generated", "dist"]))
    expect(settings.testExtensions).toEqual([".test.ts"])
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
  })
})
