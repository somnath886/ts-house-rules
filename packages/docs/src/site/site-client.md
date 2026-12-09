# site-client.mjs

Layer: `@ts-house-rules/docs` `src/site` (browser code, shipped as `assets/docs.js`). The
site's script: the package switcher and file tree, search, theme toggle, copy buttons, the
contents highlight and the phone drawer. Built with DOM calls and
`textContent`, never `innerHTML`.

## `SiteClient`

The browser script and the inline theme boot. One script serves both layouts: the package switcher runs only on a page that carries `data-package`.

```js
class SiteClient {
  static LIMIT: number
  static main: (win, doc, limit) => void
  static boot(): string
  static script(): string
}
```

- `main(win, doc, limit)`: reads `data-root` and `data-page` from `<html>`.
  - Package: inside a package (`data-package`), a "Package" `<select>` of
    `win.DOCS_PACKAGES` heads `#nav`, set to the current one; choosing
    another opens its page. Outside a package (home, report) there is no
    tree, and `#nav` lists the packages as links instead.
  - Nav: renders `win.DOCS_NAV` (the page's own package tree) into `#nav`.
    Folders are `<details>` filled
    the first time they open, so a page mounts only the branch it is in.
    The current file is marked `aria-current="page"`, its folders start
    open, and only `#nav` scrolls to it (not the page).
  - Search: matches `win.DOCS_SEARCH` rows on the name, then the path or
    the package name; each result shows its kind, name, package label and
    path inside the package;
    name prefixes rank first, then name substrings, then path-only
    matches, shorter names first; at most `limit` (`LIMIT`, 40) results.
    `⌘K` / `Ctrl+K` (anywhere) or `/` (outside a field) focuses the box,
    arrows move the selection, Enter opens it, Escape clears; a click
    outside closes the list.
  - Theme: `#theme` flips between light and dark, starting from the forced
    theme or else the system one, and saves the choice as `docs-theme`.
    Storage can be blocked (private mode, `file://` policies): the toggle
    still works for the page, it just is not remembered.
  - Copy: a click on a code block's `.copy` copies its `pre` text with the
    Clipboard API, or a hidden textarea and `execCommand` where that is
    missing or refused; the label reads "Copied" for a moment.
  - Contents: an `IntersectionObserver` marks the contents link of the
    topmost heading in the upper band of the viewport `active` (skipped
    where unsupported).
  - Drawer: `#menu` toggles `nav-open` on `<html>`, `#backdrop` clears it.
  - `win`: the `window`.
  - `doc`: the `document`.
- `boot()`: the inline `<head>` script that applies a saved `docs-theme`
  before first paint. Only `"dark"` and `"light"` are accepted; anything
  else, or blocked storage, leaves the system theme.
- `script()`: `main`'s source as a self-invoking script with `LIMIT`.
  `main` is a function-valued property so that `String(main)` is a valid
  function expression.

Used by: `site-build.mjs` (writes `assets/docs.js`).

## Tests

`site-client.test.mjs`: the serialised script parses; with a small fake DOM,
the nav opens the current branch, marks the page and fills other folders
once on toggle; the package switcher above the tree and its navigation; the
package list outside a package; results labelled with their package and
matched on its name; search ranking, the limit, the empty state, arrow keys,
Enter and Escape; the keyboard shortcuts (and `/` ignored while typing);
the theme flip from either system default, with storage blocked too; the
drawer; copying; and `boot()` accepting only the two theme names.
Real-browser behaviour (scrolling, the contents highlight, `file://`
loading, theme persistence across pages) is not covered by the test.
