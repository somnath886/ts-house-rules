# next-page-extensions.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, Next apps). The `guard` rule: when a Next
app's `pageExtensions` includes `md` or `mdx`, a sibling doc named like a route file
(`app/api/x/route.md`) would be served as a route. Off by default; a Next app turns it on:

```js
export default {
  docs: {
    routes: { under: ["app"] },
    next: { pageExtensions: true },
  },
}
```

There is no half-on state. On, it needs `docs.routes.under` (the config is refused without
it), and when it cannot read the app's setting it fails with a `guard` finding instead of
passing: no `next.config.*` at the root, or a `pageExtensions` that is not a literal array.
Off, `house-docs check` says so in its summary whenever the root has a `next.config.*`.

## `NextPageExtensions`

Reads `next.config.*` as text and lists the docs that would become routes.

```ts
class NextPageExtensions {
  static RULE: "guard"
  static NAME: "pageExtensions"
  static CONFIGS: string[]
  static SETTING: RegExp
  static MENTION: RegExp
  static MARKDOWN: RegExp
  static KEYS: string[]
  static normalize(given: unknown, where?: string): { pageExtensions: boolean }
  static requireRoutes(next: { pageExtensions: boolean }, routes: Routes, where?: string): void
  static markdownExtensions(configText: string): string[]
  static read(root: string): {
    file: string | null
    state: "missing" | "default" | "unreadable" | "listed"
    extensions: string[]
  }
  static specialDocs(files: Iterable<string>, routes: Routes): string[]
  static problems(root: string, files: Iterable<string>, routes: Routes): Finding[]
  static status(root: string, next: { pageExtensions: boolean }): string | null
}
```

- `RULE`: the rule name of its findings. It is not one of `DocsFindings.RULES`, so it cannot be
  baselined.
- `NAME`: the finding name when the guard itself cannot run.
- `CONFIGS`: the config file names tried, in order.
- `SETTING`: finds a literal `pageExtensions: [...]`.
- `MENTION`: finds the word `pageExtensions` anywhere in the config.
- `MARKDOWN`: finds `md` and `mdx` inside the literal list.
- `KEYS`: the keys `docs.next` accepts.
- `normalize(given, where)`: `{ pageExtensions }`, `false` unless set.
  - `given`: the `docs.next` object, or nothing.
  - `where`: named in errors; default `"house config"`.
  - Throws on a value that is not an object, an unknown key or a non-boolean.
- `requireRoutes(next, routes, where)`: refuses the guard without route folders, where it
  would check nothing.
  - `next`: the normalised `docs.next`.
  - `routes`: the normalised `docs.routes`.
  - `where`: named in the error; default `"house config"`.
  - Throws ``<where>: `docs.next.pageExtensions` needs `docs.routes.under` …``.
- `markdownExtensions(configText)`: the Markdown extensions a literal list holds.
  - `configText`: the text of `next.config.*`.
- `read(root)`: the first config found and what it says: `missing` (no file), `default` (no
  `pageExtensions`, so Next serves no Markdown), `unreadable` (mentioned, but not as a literal
  list) or `listed` with its Markdown extensions.
  - `root`: the repo root.
- `specialDocs(files, routes)`: the `.md` and `.mdx` files that are route files
  (`DocsRoutes.isRouteFile`), sorted.
  - `files`: the walked files.
  - `routes`: the normalised `docs.routes`.
- `problems(root, files, routes)`: the findings of an enabled guard: one per special doc when
  the config lists a Markdown extension; one for the guard itself when the config is missing
  (doc `next.config`) or unreadable (doc the config file); `[]` otherwise.
  - `root`: the repo root.
  - `files`: the walked files.
  - `routes`: the normalised `docs.routes`.
- `status(root, next)`: the summary line `house-docs check` prints: on (with what the config
  serves), on but unable to run, off beside a `next.config.*`, or `null` with neither.
  - `root`: the repo root.
  - `next`: the normalised `docs.next`.

Used by: `docs-config.mjs`, `docs-findings.mjs` and `cli.mjs`.

## Tests

`next-page-extensions.test.mjs`: the option and its refusals; reading the list; the special
docs; findings for a plain list and one with Markdown; a missing config and an unreadable list
reported as findings; the option refused without `routes.under`; every status line;
`DocsFindings.run` with the option off and on.
