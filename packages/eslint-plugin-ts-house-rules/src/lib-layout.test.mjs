import path from "node:path"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HousePresets } from "./presets.mjs"
import { HouseSettings } from "./settings.mjs"
import { HouseLibLayout, libLayout } from "./lib-layout.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const parser = tseslint.parser
const root = path.resolve("/repo")
const at = (rel) => path.join(root, rel)
const options = [{ root }]
const settings = { house: { layers: HousePresets.layersFor(["next", "shadcn"]) } }
const tester = new RuleTester({ languageOptions: { parser }, settings })

tester.run("lib-layout", libLayout, {
  valid: [
    { code: 'import { db } from "./db"', filename: at("lib/server/repo.ts"), options },
    { code: 'import { fmt } from "@/lib/shared/fmt"', filename: at("lib/server/a.ts"), options },
    { code: 'import { fmt } from "../shared/fmt"', filename: at("lib/client/a.ts"), options },
    { code: 'import { fmt } from "@/lib/shared/fmt"', filename: at("lib/shared/b.ts"), options },
    { code: "export const cn = () => ''", filename: at("lib/utils.ts"), options },
    { code: 'import { db } from "@/lib/server/db"', filename: at("app/api/x/route.ts"), options },
    { code: 'import { z } from "zod"', filename: at("lib/shared/schema.ts"), options },
    {
      code: "export const loose = 1",
      filename: at("lib/loose.ts"),
      options: [{ root, libLayout: false }],
    },
    {
      code: "export const loose = 1",
      filename: at("src/lib/loose.ts"),
      options,
    },
  ],
  invalid: [
    {
      code: 'import { db } from "@/lib/server/db"',
      filename: at("lib/client/a.ts"),
      options,
      errors: [
        {
          messageId: "crossing",
          data: {
            from: "client",
            to: "server",
            target: "lib/server/db",
            allowed: "client, shared",
          },
        },
      ],
    },
    {
      code: 'import { store } from "../client/store"',
      filename: at("lib/server/a.ts"),
      options,
      errors: [
        {
          messageId: "crossing",
          data: {
            from: "server",
            to: "client",
            target: "lib/client/store",
            allowed: "server, shared",
          },
        },
      ],
    },
    {
      code: 'export { db } from "@/lib/server/db"',
      filename: at("lib/shared/a.ts"),
      options,
      errors: [
        {
          messageId: "crossing",
          data: { from: "shared", to: "server", target: "lib/server/db", allowed: "shared" },
        },
      ],
    },
    {
      code: "export const helper = 1",
      filename: at("lib/helpers.ts"),
      options,
      errors: [
        {
          messageId: "placement",
          data: { dir: "lib", layers: "server/, client/, shared/", path: "lib/helpers.ts" },
        },
      ],
    },
    {
      code: "export const x = 1",
      filename: at("lib/api/x.ts"),
      options,
      errors: [{ messageId: "placement" }],
    },
    {
      code: 'import { db } from "../server/db"',
      filename: at("src/lib/client/a.ts"),
      options: [{ root, libLayout: { dir: "src/lib" } }],
      errors: [{ messageId: "crossing" }],
    },
  ],
})

describe("HouseLibLayout", () => {
  const layout = HouseSettings.resolve({
    layers: HousePresets.layersFor(["next", "shadcn"]),
  }).libLayout
  const strict = { dir: "lib", layers: { client: [], shared: ["shared"] }, allow: [] }

  it("locates a path in the lib folder", () => {
    expect(HouseLibLayout.locate("lib/server/db.ts", layout)).toEqual({
      layer: "server",
      head: "server",
      direct: false,
    })
    expect(HouseLibLayout.locate("lib/utils.ts", layout)).toEqual({
      layer: null,
      head: "utils.ts",
      direct: true,
    })
    expect(HouseLibLayout.locate("lib", layout)).toBeNull()
    expect(HouseLibLayout.locate("components/a.ts", layout)).toBeNull()
  })

  it("allows listed entries by their stem", () => {
    expect(HouseLibLayout.stem("utils.test.ts")).toBe("utils")
    expect(HouseLibLayout.allowed("utils.md", layout)).toBe(true)
    expect(HouseLibLayout.allowed("helpers.ts", layout)).toBe(false)
  })

  it("reports misplaced files only", () => {
    expect(HouseLibLayout.placement("lib/shared/a.ts", layout)).toBeNull()
    expect(HouseLibLayout.placement("lib/utils.test.ts", layout)).toBeNull()
    expect(HouseLibLayout.placement("app/a.ts", layout)).toBeNull()
    expect(HouseLibLayout.placement("lib/server.ts", layout)?.messageId).toBe("placement")
  })

  it("reports imports across layers", () => {
    expect(HouseLibLayout.crossing("lib/server/a.ts", "lib/shared/b", layout)).toBeNull()
    expect(HouseLibLayout.crossing("app/a.ts", "lib/server/b", layout)).toBeNull()
    expect(HouseLibLayout.crossing("lib/client/a.ts", "lib/utils", layout)).toBeNull()
    expect(HouseLibLayout.crossing("lib/client/a.ts", "lib/client/b", strict)?.data.allowed).toBe(
      "nothing in lib",
    )
    expect(HouseLibLayout.crossing("lib/x/a.ts", "lib/client/b", strict)).toBeNull()
  })
})
