import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { HouseSettings } from "./settings.mjs"

export class HouseConfigLoader {
  static FILES = ["house.config.mjs", "house.config.js"]

  static async importFile(file) {
    const module = await import(pathToFileURL(file).href)
    return HouseSettings.define(module.default ?? { ...module })
  }

  static async load(root, explicit = null) {
    if (explicit) {
      const file = path.resolve(root, explicit)
      if (!fs.existsSync(file)) throw new Error(`house config not found: ${file}`)
      return { config: await HouseConfigLoader.importFile(file), source: file }
    }
    for (const name of HouseConfigLoader.FILES) {
      const file = path.join(root, name)
      if (fs.existsSync(file)) {
        return { config: await HouseConfigLoader.importFile(file), source: file }
      }
    }
    const manifest = path.join(root, "package.json")
    if (fs.existsSync(manifest)) {
      const json = JSON.parse(fs.readFileSync(manifest, "utf8"))
      if (json.house !== undefined) {
        return { config: HouseSettings.define(json.house), source: `${manifest}#house` }
      }
    }
    return { config: {}, source: null }
  }
}
