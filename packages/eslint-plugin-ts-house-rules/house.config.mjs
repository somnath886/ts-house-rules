import { defineHouseConfig } from "./src/settings.mjs"

export default defineHouseConfig({
  root: import.meta.dirname,
  presets: [],
  roots: ["src"],
  testedRoots: ["src"],
  testExtensions: [".test.mjs"],
})
