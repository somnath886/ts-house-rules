import house from "./house.config.mjs"
import { HousePlugin } from "./src/index.mjs"

export default [
  { ignores: ["node_modules/**"] },
  {
    files: ["**/*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
  },
  ...HousePlugin.configure(house),
]
