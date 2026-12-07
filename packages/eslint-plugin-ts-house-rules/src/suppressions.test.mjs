import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { HouseSuppressions } from "./suppressions.mjs"

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-suppressions-")))
const prefix = "house/"

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

const doc = [
  "# file",
  "## Suppressions",
  "",
  "- `react-hooks/exhaustive-deps`: deps are primitives on purpose.",
  "- `@ts-expect-error`: upstream types lag.",
  "### Detail",
  "- `no-alert` stays inside the section because level three does not end it.",
  "## Tests",
  "- `no-console` sits outside the section.",
].join("\n")

describe("HouseSuppressions", () => {
  it("extracts the Suppressions section up to the next level one or two heading", () => {
    const section = HouseSuppressions.section(doc)
    expect(section).toContain("react-hooks/exhaustive-deps")
    expect(section).toContain("no-alert")
    expect(section).not.toContain("no-console")
    expect(HouseSuppressions.section("# none")).toBeNull()
    expect(HouseSuppressions.section(null)).toBeNull()
    expect(HouseSuppressions.section("## Suppressions")).toBe("")
  })

  it("parses the two allowed directive forms", () => {
    expect(HouseSuppressions.directive(" @ts-expect-error ")).toEqual({
      kind: "ts",
      names: ["@ts-expect-error"],
    })
    expect(HouseSuppressions.directive(" @ts-expect-error lagging types")).toEqual({
      kind: "ts",
      names: ["@ts-expect-error"],
    })
    expect(HouseSuppressions.directive(" eslint-disable-next-line a/b, c -- why")).toEqual({
      kind: "eslint",
      names: ["a/b", "c"],
    })
    expect(HouseSuppressions.directive(" eslint-disable-next-line")).toBeNull()
    expect(HouseSuppressions.directive(" eslint-disable no-console")).toBeNull()
    expect(HouseSuppressions.directive(" @ts-ignore")).toBeNull()
    expect(HouseSuppressions.directive(" @ts-expect-errorx")).toBeNull()
    expect(HouseSuppressions.directive(" eslint-disable-next-line a b")).toBeNull()
    expect(HouseSuppressions.directive(" eslint-disable-next-line ,")).toBeNull()
    expect(HouseSuppressions.directive(" plain words")).toBeNull()
  })

  it("takes the leading backticked token of each list item as an entry", () => {
    const section = [
      "- `react-hooks/exhaustive-deps` — deps are primitives on purpose.",
      "* `@ts-expect-error`: upstream types lag.",
      "+ ` no-alert ` padded",
      "1. `no-undef` numbered",
      "2) `no-var` numbered with a paren",
      "  - `nested/rule` nested item",
      "We never disable `no-console` here.",
      "- we never disable `no-eval` either",
      "-`no-tight` needs a space after the marker",
      "`no-bare` is not a list item",
      "```md",
      "- `fenced/rule` inside a code fence",
      "```",
      "~~~",
      "- `tilde/rule` inside a tilde fence",
      "~~~",
      "- `after-fence` counts again",
    ].join("\n")
    expect(HouseSuppressions.entries(section)).toEqual([
      "react-hooks/exhaustive-deps",
      "@ts-expect-error",
      "no-alert",
      "no-undef",
      "no-var",
      "nested/rule",
      "after-fence",
    ])
    expect(HouseSuppressions.entries("- `a`\r\n- `b`")).toEqual(["a", "b"])
    expect(HouseSuppressions.entries(null)).toEqual([])
  })

  it("locks every rule in the configured namespace", () => {
    expect(HouseSuppressions.locked("house/no-comments", prefix)).toBe(true)
    expect(HouseSuppressions.locked("no-console", prefix)).toBe(false)
    expect(HouseSuppressions.locked("x/house/y", prefix)).toBe(false)
    expect(HouseSuppressions.locked("acme/rule", "acme/")).toBe(true)
  })

  it("allows a directive only when every name is listed", () => {
    const allows = (body, markdown) => HouseSuppressions.allows(body, markdown, prefix)
    expect(allows(" eslint-disable-next-line react-hooks/exhaustive-deps", doc)).toBe(true)
    expect(allows(" eslint-disable-next-line react-hooks/exhaustive-deps, no-alert", doc)).toBe(
      true,
    )
    expect(allows(" eslint-disable-next-line no-console", doc)).toBe(false)
    expect(allows(" @ts-expect-error reason", doc)).toBe(true)
    expect(allows(" @ts-expect-error reason", "# no section")).toBe(false)
    expect(allows(" @ts-expect-error reason", null)).toBe(false)
    expect(allows(" a plain comment", doc)).toBe(false)
  })

  it("rejects names that appear only in prose or only as a prefix or suffix", () => {
    const prose = [
      "## Suppressions",
      "",
      "We never disable `no-console` in this file.",
      "- we also never disable `no-eval`",
      "- `no-undef` — real entry",
      "- `no-alert-extra` — longer name",
    ].join("\n")
    const allows = (body) => HouseSuppressions.allows(body, prose, prefix)
    expect(allows(" eslint-disable-next-line no-console")).toBe(false)
    expect(allows(" eslint-disable-next-line no-eval")).toBe(false)
    expect(allows(" eslint-disable-next-line no-undef")).toBe(true)
    expect(allows(" eslint-disable-next-line no-alert")).toBe(false)
  })

  it("never allows a locked rule, even when listed", () => {
    const listed =
      "## Suppressions\n\n- `house/no-comments` — not honoured\n- `no-console` — fine\n"
    const allows = (body) => HouseSuppressions.allows(body, listed, prefix)
    expect(allows(" eslint-disable-next-line house/no-comments")).toBe(false)
    expect(allows(" eslint-disable-next-line no-console, house/no-comments")).toBe(false)
    expect(allows(" eslint-disable-next-line no-console")).toBe(true)
  })

  it("reads a doc or returns null when it is missing", () => {
    const file = path.join(dir, "x.md")
    fs.writeFileSync(file, "# x")
    expect(HouseSuppressions.readDoc(file)).toBe("# x")
    expect(HouseSuppressions.readDoc(path.join(dir, "missing.md"))).toBeNull()
  })
})
