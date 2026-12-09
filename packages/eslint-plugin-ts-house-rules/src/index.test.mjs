import { describe, expect, it } from "vitest"
import plugin, * as api from "./index.mjs"

describe("index", () => {
  it("exports the plugin as default and the public classes by name", () => {
    expect(plugin).toBe(api.housePlugin)
    expect(Object.keys(api).sort()).toEqual([
      "HouseBaseline",
      "HousePlugin",
      "HousePresets",
      "HouseRepoCheck",
      "HouseRepoCheckCli",
      "HouseSettings",
      "default",
      "defineHouseConfig",
      "housePlugin",
    ])
    expect(api.defineHouseConfig({ presets: ["next"] })).toEqual({ presets: ["next"] })
  })
})
