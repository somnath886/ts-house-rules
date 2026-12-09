import { defineHouseConfig } from "../eslint-plugin-ts-house-rules/src/settings.mjs"

export default defineHouseConfig({
  root: import.meta.dirname,
  presets: [],
  roots: ["src"],
  testedRoots: ["src"],
  testExtensions: [".test.mjs"],
})
