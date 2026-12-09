# site-style.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only, pure). The site's stylesheet
(`assets/docs.css`): design tokens for both themes, the role colours of the
chips, and the component styles.

## `SiteStyle`

The stylesheet as a string, for both layouts and both themes.

```js
class SiteStyle {
  static LIGHT: Record<string, string>
  static DARK: Record<string, string>
  static TONES: { light: Record<Tone, [bg, fg, border]>, dark: Record<Tone, [bg, fg, border]> }
  static BASE: string
  static vars(tokens): string
  static tones(mode): string
  static theme(): string
  static darkCode(): string
  static css(): string
}
type Tone = "blue" | "amber" | "green" | "violet" | "slate" | "neutral"
```

- `LIGHT` / `DARK`: the same custom properties (`--bg`, `--panel`,
  `--text`, `--muted`, `--border`, `--accent`, `--code-bg`, `--shadow`, …)
  with each theme's values. `TONES`: background, text and border per role
  colour (`--blue-bg`, `--blue-fg`, `--blue-bd`, …), used by chips, stat
  icons and the security callout.
- `vars(tokens)`, `tones(mode)`: the declarations for one theme.
  - `tokens`: a theme's custom properties.
- `theme()`: light on `:root`; dark under `prefers-color-scheme: dark`
  unless the page forces `data-theme="light"`, and whenever it forces
  `data-theme="dark"` (the toggle in `SiteClient`).
- `darkCode()`: shiki writes both themes as `--shiki-light` /
  `--shiki-dark` variables; light is the default in `BASE`, and this
  switches code to the dark ones under the same two conditions.
- `BASE`: the layout and components, which only read the tokens: the
  frosted top bar, the search panel, the file tree (chevrons and file icons
  are CSS masks, not markup), the contents column with its active marker,
  symbol sections as cards with an `export` tag, the security section as an
  amber callout, code blocks with their header, tables, coverage bars, the
  home hero and package cards, the sidebar's package switcher and package
  list, the search results' package label, stat tiles, folder cards, file
  rows, and the layout steps (no
  contents column under 1240px; a slide-in file drawer under 920px).
- `css()`: `theme()` + `BASE` + `darkCode()`.

The parameters of the members described together above:

- `tones`:
  - `mode`: `light` or `dark`.

Used by: `site-html.mjs` (`SiteHtml.CSS`).

## Tests

`site-style.test.mjs`: both themes define the same tokens and tones, the
serialisers, the three theme selectors for tokens and for code, and that
every `var(--…)` the stylesheet reads is defined (shiki's own variables
aside), so a typo in a token name fails the test.
