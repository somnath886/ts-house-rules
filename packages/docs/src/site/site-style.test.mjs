import { describe, expect, it } from "vitest"
import { SiteStyle } from "./site-style.mjs"

const defined = (css) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))
const used = (css) => new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]))

describe("SiteStyle", () => {
  it("defines the same tokens and tones for both themes", () => {
    expect(Object.keys(SiteStyle.DARK)).toEqual(Object.keys(SiteStyle.LIGHT))
    expect(Object.keys(SiteStyle.TONES.dark)).toEqual(Object.keys(SiteStyle.TONES.light))
  })

  it("serialises tokens and tones as custom properties", () => {
    expect(SiteStyle.vars({ "--a": "1", "--b": "red" })).toBe("--a: 1; --b: red;")
    expect(SiteStyle.tones("light")).toContain(
      "--blue-bg: #eff5ff; --blue-fg: #1d4ed8; --blue-bd: #cfe0ff;",
    )
  })

  it("applies dark tokens for the system preference unless light is forced, and when dark is forced", () => {
    const theme = SiteStyle.theme()
    expect(theme).toContain(":root { color-scheme: light; --bg: #ffffff;")
    expect(theme).toContain(
      '@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; --bg: #0b0d12;',
    )
    expect(theme).toContain(':root[data-theme="dark"] { color-scheme: dark; --bg: #0b0d12;')
    const code = SiteStyle.darkCode()
    expect(code).toContain(
      ':root:not([data-theme="light"]) .shiki span { color: var(--shiki-dark) !important; }',
    )
    expect(code).toContain(
      ':root[data-theme="dark"] .shiki span { color: var(--shiki-dark) !important; }',
    )
  })

  it("only uses custom properties that it defines or shiki sets", () => {
    const css = SiteStyle.css()
    const known = defined(css)
    const missing = [...used(css)].filter(
      (name) => !known.has(name) && !name.startsWith("--shiki-"),
    )
    expect(missing).toEqual([])
  })
})
