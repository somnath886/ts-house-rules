# site-markdown.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only). Renders one doc to HTML with
`react-markdown` (sync) and `remark-gfm`, a rehype pass of its own for anchors, links and
highlighting, `shiki` for code, and `renderToStaticMarkup`. These are regular dependencies of
the package.

Not VitePress or MDX: both parse Markdown as templates (Vue, JSX), and these
docs are full of signatures like `Readonly<Record<…>>` and `{ signal }`
that those parsers read as markup.

## `SiteMarkdown`

Renders one doc to HTML and reads its layer and summary.

```js
class SiteMarkdown {
  static THEMES: { light: "github-light", dark: "github-dark" }
  static LANGS: string[]
  static HEADINGS: Set<string>
  static SCHEME: RegExp
  static highlighter(): Promise<Highlighter>
  static blocks(markdown): string[]
  static layer(markdown): string | null
  static plain(text): string
  static summary(markdown, limit = 220): string
  static textOf(node): string
  static slug(text): string
  static headingId(node): { id, symbol: boolean, text }
  static unique(ctx, id): string
  static highlight(node, ctx): Element
  static element(tagName, className, children, properties = {}): Element
  static isSymbolHeading(node): boolean
  static sections(tree): void
  static link(href, child, className): Element
  static codeLink(node, ctx): Element
  static rewriteHref(node, ctx): void
  static visit(node, ctx): void
  static plugin(ctx): (tree) => void
  static context(page, shared): Context
  static render(markdown, ctx): string
}
type Context = { page, dir, index, symbols, highlighter, headings: Heading[], missing: string[], ids: Map }
type Heading = { depth, text, id, symbol: boolean }
```

Text helpers (raw Markdown, no parse):

- `blocks(markdown)`: the non-empty paragraphs (split on blank lines).
  - `markdown`: the doc's Markdown.
- `layer(markdown)`: the parenthetical of the `Layer:` paragraph
  (`shared, pure`), whitespace collapsed, so a line wrap inside it is fine.
  `null` without one.
  - `markdown`: the doc's Markdown.
- `summary(markdown, limit)`: the first paragraph that is not a heading,
  fence, table, list or quote, without the `Layer: … (…).` prefix, links,
  backticks or emphasis, cut to `limit` characters with `…`.
  - `markdown`: the doc's Markdown.
- `plain(text)`, `slug(text)` (`section` when nothing is left),
  `textOf(node)` (a hast node's text).
  - `text`: plain or inline text.

Rendering:

- `highlighter()`: a shiki highlighter with `THEMES` and `LANGS` loaded.
  The caller disposes it.
- `context(page, shared)`: the per-page state `render` fills: `headings`
  (for the table of contents) and `missing` (repo paths that no longer
  exist).
  - `page`: the page being rendered.
  - `shared`: what every page shares: the link index, the symbols and the highlighter.
- `render(markdown, ctx)`: HTML. Raw HTML in the Markdown is dropped
  (`skipHtml`) and `react-markdown`'s default URL filter removes
  `javascript:` and other unsafe links.
  - `markdown`: the doc's Markdown.
  - `ctx`: the page's render context (`context`).
- `plugin(ctx)` / `visit(node, ctx)`: the rehype pass:
  - `pre` → `highlight`: shiki hast with both themes as CSS variables
    (`defaultColor: false`); an unknown language renders as plain text.
    Wrapped in `div.codeblock` with a header: the fence's language and a
    `button.copy` (wired by `SiteClient`).
  - `h1`–`h4` → `headingId`: a heading that starts with a code span gets the
    symbol id (`SiteLinks.symbolId`), so ``## `KitFoo` (default export)``
    is `#KitFoo` and matches the search index; others get a slug. `unique`
    suffixes repeats (`tests`, `tests-2`). Headings are not linked inside;
    `h2`–`h4` get a trailing `a.anchor` (`#`) to their own id.
    `isSymbolHeading`: the heading starts with a code span.
  - `a` → `rewriteHref`: a relative link to a `.md` or source becomes the
    page link; anchors and URLs with a scheme are left alone.
  - inline `code` → `codeLink`: a repo path links to its page or folder
    index (`ref`), or is marked `gone` and recorded in `ctx.missing`; else
    a sibling file name links (`ref`); else a known symbol links (`sym`,
    built by `link`). Code inside an existing `a` is left alone.
  - then `sections(tree)`: each top-level `h2` and everything up to the next
    `h2` or `h1` becomes a `section.sec`: `sec-symbol` for a symbol heading
    (styled as a card), else `sec-<id>` (`sec-security`, `sec-tests`, …).
    What precedes the first `h2` (title, lead paragraph) stays outside.
    `element` builds the hast nodes.
  - `ctx`: the page's render context (`context`).

The parameters of the members described together above:

- `textOf`:
  - `node`: a hast node.
- `slug`:
  - `text`: plain or inline text.
- `headingId`:
  - `node`: a hast node.
- `unique`:
  - `ctx`: the page's render context (`context`).
  - `id`: a heading id.
- `highlight`:
  - `node`: a hast node.
  - `ctx`: the page's render context (`context`).
- `element`:
  - `tagName`: the element name.
  - `className`: the class, or none.
  - `children`: the element's child nodes.
  - `properties`: extra properties; default none.
- `isSymbolHeading`:
  - `node`: a hast node.
- `sections`:
  - `tree`: the rendered hast root.
- `link`:
  - `href`: the link target.
  - `child`: the link's content node.
  - `className`: the class, or none.
- `codeLink`:
  - `node`: a hast node.
  - `ctx`: the page's render context (`context`).
- `rewriteHref`:
  - `node`: a hast node.
  - `ctx`: the page's render context (`context`).
- `visit`:
  - `node`: a hast node.
  - `ctx`: the page's render context (`context`).

Used by: `site-build.mjs`.

## Security

The docs are the repo's own text, but they quote user-facing strings and
HTML. `skipHtml` and the URL filter mean no doc can inject markup or a
script into the site.

## Tests

`site-markdown.test.mjs`: layer parsing across wrapped lines, summaries,
slugs, heading ids and anchors (symbol, default export, duplicates),
section grouping, the code block header, symbol, path,
folder, sibling and relative-link rewriting, removed paths, raw HTML and
`javascript:` links stripped, and real shiki highlighting with the
plain-text fallback.
