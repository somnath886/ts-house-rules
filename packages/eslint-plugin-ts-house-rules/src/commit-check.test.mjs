import { describe, expect, it } from "vitest"
import { HouseCommitCheck } from "./commit-check.mjs"

const empty = () => ""
const reason = (file, text = "") => HouseCommitCheck.secretReason(file, () => text)

describe("HouseCommitCheck.settings", () => {
  it("fills in the defaults and lets each list replace its own", () => {
    expect(HouseCommitCheck.settings()).toEqual(HouseCommitCheck.DEFAULTS)
    expect(HouseCommitCheck.settings({ blocked: [] })).toEqual({ blocked: [], allowed: [] })
    expect(HouseCommitCheck.settings({ allowed: [".env.test"] })).toEqual({
      blocked: HouseCommitCheck.DEFAULTS.blocked,
      allowed: [".env.test"],
    })
  })
  it("rejects a wrong shape instead of ignoring it", () => {
    for (const value of [null, [], "x"]) {
      expect(() => HouseCommitCheck.settings(value)).toThrow("must be an object")
    }
    expect(() => HouseCommitCheck.settings({ block: [] })).toThrow("commitHygiene.block")
    for (const blocked of ["mocks/**", [1], [""], undefined]) {
      expect(() => HouseCommitCheck.settings({ blocked })).toThrow("is a list of globs")
    }
  })
})

describe("HouseCommitCheck.secretReason", () => {
  it.each([
    [".env", "environment file"],
    ["apps/web/.ENV", "environment file"],
    [".envrc", "environment file"],
    [".env.production", "environment file"],
    ["certs/server.pem", "PEM key or certificate"],
    ["server.key", "key file"],
    ["store.p12", "key file"],
    ["store.pfx", "key file"],
    ["credentials.json", "credentials file"],
    ["credentials-prod.json", "credentials file"],
    [".netrc", "credentials file"],
    [".git-credentials", "credentials file"],
    ["id_rsa", "SSH private key"],
    ["keys/id_ed25519_deploy", "SSH private key"],
  ])("names %s", (file, expected) => {
    expect(reason(file)).toBe(expected)
  })
  it.each([
    ".env.example",
    ".env.local.sample",
    ".env.d.ts",
    ".env.md",
    "src/env.ts",
    "credentials.example.json",
    "id_rsa.pub",
    "src/id_rsa-parser.ts",
    "src/key.ts",
  ])("passes %s", (file) => {
    expect(reason(file)).toBeNull()
  })
  it("reads an .npmrc for a literal token", () => {
    const line = "//registry.example/:_authToken"
    expect(reason(".npmrc", `${line}=abc123\n`)).toBe(".npmrc with a registry token")
    expect(reason("a/.npmrc", "save-exact=true\n_password = abc\n")).not.toBeNull()
    expect(reason(".npmrc", "save-exact=true\n")).toBeNull()
    expect(reason(".npmrc", `${line}=\${NPM_TOKEN}\r\n_auth="\${NPM_AUTH?}"\n`)).toBeNull()
    expect(reason(".npmrc", `${line}=\nsave-exact=true\n`)).toBeNull()
    expect(reason(".npmrc", `${line}=\${NPM_TOKEN}abc\n`)).not.toBeNull()
  })
})

describe("HouseCommitCheck.pattern", () => {
  it.each([
    ["mocks/**", "mocks/a/b.json", true],
    ["mocks/**", "src/mocks/a.json", false],
    ["mocks/**", "mocks/a\nb.json", true],
    ["**/*.har", "a.har", true],
    ["**/*.har", "x/y/a.har", true],
    ["**/*.har", "a.hard", false],
    ["*.csv", "x/a.csv", false],
    ["data/?.{csv,json}", "data/a.json", true],
    ["data/?.{csv,json}", "data/ab.json", false],
    ["app/[id]/a.b", "app/[id]/a.b", true],
    ["app/[id]/a.b", "app/i/axb", false],
    ["a{b", "a{b", true],
  ])("%s against %j is %s", (glob, file, expected) => {
    expect(HouseCommitCheck.pattern(glob).test(file)).toBe(expected)
  })
})

describe("HouseCommitCheck.findings", () => {
  it("reports each file once and lets allowed win", () => {
    const settings = HouseCommitCheck.settings({
      blocked: ["samples/**"],
      allowed: ["**/.env.test", "samples/ok.json"],
    })
    const files = [
      "src/a.ts",
      ".env",
      ".env.test",
      "samples/.env",
      "samples/ok.json",
      "samples/a.json",
    ]
    expect(HouseCommitCheck.findings(files, settings, empty)).toEqual([
      { file: ".env", reason: "environment file" },
      { file: "samples/.env", reason: "environment file" },
      { file: "samples/a.json", reason: "matches commitHygiene.blocked: samples/**" },
    ])
  })
})
