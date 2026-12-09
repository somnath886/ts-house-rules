import { posix } from "node:path"
import { DocsScope } from "./docs-scope.mjs"

export class DocsRoutes {
  static STEMS = [
    "page",
    "layout",
    "template",
    "loading",
    "error",
    "not-found",
    "global-error",
    "global-not-found",
    "default",
    "forbidden",
    "unauthorized",
    "route",
    "icon",
    "apple-icon",
    "opengraph-image",
    "twitter-image",
    "sitemap",
    "robots",
    "manifest",
  ]
  static KEYS = ["under", "stems"]

  static list(given, key, where) {
    if (!Array.isArray(given) || given.some((item) => typeof item !== "string" || !item)) {
      throw new Error(`${where}: \`docs.routes.${key}\` must be an array of non-empty strings`)
    }
    return [...given]
  }

  static normalize(given, where = "house config") {
    const routes = given ?? {}
    if (routes === null || typeof routes !== "object" || Array.isArray(routes)) {
      throw new Error(`${where}: \`docs.routes\` must be an object`)
    }
    for (const key of Object.keys(routes)) {
      if (!DocsRoutes.KEYS.includes(key)) {
        throw new Error(`${where}: unknown key \`docs.routes.${key}\``)
      }
    }
    return {
      under: DocsRoutes.list(routes.under ?? [], "under", where),
      stems: DocsRoutes.list(routes.stems ?? DocsRoutes.STEMS, "stems", where),
    }
  }

  static base(file, routes) {
    if (!routes.under.length) return -1
    const patterns = routes.under.map((pattern) => DocsScope.glob(pattern))
    const segments = posix.dirname(file).split("/")
    for (let end = 1; end <= segments.length; end += 1) {
      const prefix = segments.slice(0, end).join("/")
      if (patterns.some((pattern) => pattern.test(prefix))) return end
    }
    return -1
  }

  static isRouteFile(file, routes) {
    return (
      routes.stems.includes(posix.basename(file).split(".")[0]) && DocsRoutes.base(file, routes) > 0
    )
  }

  static title(file, routes) {
    const name = posix.basename(file)
    if (!DocsRoutes.isRouteFile(file, routes)) return name
    const route = posix.dirname(file).split("/").slice(DocsRoutes.base(file, routes)).join("/")
    return `${route || "/"} · ${name}`
  }
}
