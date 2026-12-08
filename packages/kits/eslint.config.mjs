import tseslint from "typescript-eslint"
import house from "./house.config.mjs"
import { HousePlugin } from "../eslint-plugin-ts-house-rules/src/index.mjs"

export default [
  { ignores: ["node_modules/**"] },
  {
    files: ["**/*.ts"],
    languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
  },
  ...HousePlugin.configure(house),
]
