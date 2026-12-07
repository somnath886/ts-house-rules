import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { HouseConfigLoader } from "./config-loader.mjs"

const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-config-")))
const tree = (name, files) => {
  const root = path.join(base, name)
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    fs.writeFileSync(path.join(root, rel), text)
  }
  fs.mkdirSync(root, { recursive: true })
  return root
}

afterAll(() => fs.rmSync(base, { recursive: true, force: true }))

describe("HouseConfigLoader", () => {
  it("prefers house.config.mjs", async () => {
    const root = tree("mjs", {
      "house.config.mjs": 'export default { presets: ["next"] }\n',
      "package.json": '{ "house": { "presets": ["vite"] } }',
    })
    expect(await HouseConfigLoader.load(root)).toEqual({
      config: { presets: ["next"] },
      source: path.join(root, "house.config.mjs"),
    })
  })

  it("falls back to house.config.js, then package.json#house, then nothing", async () => {
    const js = tree("js", { "house.config.js": "export default { roots: ['lib'] }\n" })
    expect((await HouseConfigLoader.load(js)).config).toEqual({ roots: ["lib"] })
    const manifest = tree("manifest", { "package.json": '{ "house": { "roots": ["app"] } }' })
    expect(await HouseConfigLoader.load(manifest)).toEqual({
      config: { roots: ["app"] },
      source: `${path.join(manifest, "package.json")}#house`,
    })
    const bare = tree("bare", { "package.json": '{ "name": "x" }' })
    expect(await HouseConfigLoader.load(bare)).toEqual({ config: {}, source: null })
    expect(await HouseConfigLoader.load(tree("empty", {}))).toEqual({ config: {}, source: null })
  })

  it("passes the docs-check and commit hook keys through untouched", async () => {
    const root = tree("shared", {
      "house.config.mjs":
        "export default { roots: ['src'], docs: { roots: ['src'], requireDocs: true }, commitHygiene: { blocked: ['.env'] } }\n",
    })
    const { config } = await HouseConfigLoader.load(root)
    expect(config.docs).toEqual({ roots: ["src"], requireDocs: true })
    expect(config.commitHygiene).toEqual({ blocked: [".env"] })
  })

  it("loads an explicit file and validates every source", async () => {
    const root = tree("explicit", {
      "config/rules.mjs": "export default { roots: ['src'] }\n",
      "typo.mjs": "export default { rootz: [] }\n",
      "named.mjs": "export const roots = ['lib']\n",
      "empty.mjs": "export {}\n",
    })
    expect((await HouseConfigLoader.load(root, "config/rules.mjs")).config).toEqual({
      roots: ["src"],
    })
    expect(await HouseConfigLoader.importFile(path.join(root, "named.mjs"))).toEqual({
      roots: ["lib"],
    })
    expect(await HouseConfigLoader.importFile(path.join(root, "empty.mjs"))).toEqual({})
    await expect(HouseConfigLoader.load(root, "typo.mjs")).rejects.toThrow('unknown key "rootz"')
    await expect(HouseConfigLoader.load(root, "missing.mjs")).rejects.toThrow(
      "house config not found",
    )
  })
})
