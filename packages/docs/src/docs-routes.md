# docs-routes.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). Knows which files are route
files (`docs.routes`): a file whose base name is one of `stems`, below a folder one of the
`under` patterns matches. The site titles such a page with its route, and the Next guard
(`next-page-extensions.mjs`) looks for docs named like one.

```js
export default {
  docs: {
    routes: { under: ["app"] },
  },
}
```

`under` takes globs (`DocsScope.glob`) matched against folder paths: `app` is the repo's own
`app/`, `**/app` any folder named `app` (`apps/playground/src/app`). With no `under`, nothing
is a route file.

## `DocsRoutes`

Validates `docs.routes` and classifies files.

```ts
class DocsRoutes {
  static STEMS: string[]
  static KEYS: string[]
  static list(given: unknown, key: string, where: string): string[]
  static normalize(given: unknown, where?: string): Routes
  static base(file: string, routes: Routes): number
  static isRouteFile(file: string, routes: Routes): boolean
  static title(file: string, routes: Routes): string
}
type Routes = { under: string[]; stems: string[] }
```

- `STEMS`: the default stems, the App Router's special files (`page`, `layout`, `route`,
  `loading`, `error`, `not-found` and the rest).
- `KEYS`: the keys `docs.routes` accepts.
- `list(given, key, where)`: a copy of a list of non-empty strings.
  - `given`: the configured value.
  - `key`: the key, named in the error.
  - `where`: the config file, named in the error.
- `normalize(given, where)`: `under` (default `[]`) and `stems` (default `STEMS`).
  - `given`: the `docs.routes` object, or nothing.
  - `where`: named in errors; default `"house config"`.
  - Throws on a value that is not an object, an unknown key or a list of the wrong shape.
- `base(file, routes)`: how many leading folders of `file` make up the shortest folder path an
  `under` pattern matches, or `-1`.
  - `file`: a repo-relative path.
  - `routes`: the normalised options.
- `isRouteFile(file, routes)`: whether the base name before the first dot is a stem and the
  file sits below a route folder.
  - `file`: a repo-relative path.
  - `routes`: the normalised options.
- `title(file, routes)`: `<route> · <file name>` for a route file (`/` at the route folder
  itself), else the file name.
  - `file`: a repo-relative path.
  - `routes`: the normalised options.

Used by: `docs-config.mjs`, `next-page-extensions.mjs`, `site/site-tree.mjs`.

## Tests

`docs-routes.test.mjs`: the defaults and refusals; titles under a nested `app` folder and
under the repo's own; non-route files, private folders and the no-`under` default.
