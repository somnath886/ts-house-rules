import { existsSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsRoutes } from "./docs-routes.mjs"

export class NextPageExtensions {
  static RULE = "guard"
  static NAME = "pageExtensions"
  static CONFIGS = ["next.config.ts", "next.config.mts", "next.config.mjs", "next.config.js"]
  static SETTING = /pageExtensions\s*:\s*\[([^\]]*)\]/
  static MENTION = /\bpageExtensions\b/
  static MARKDOWN = /["'`](mdx?)["'`]/g
  static KEYS = ["pageExtensions"]

  static normalize(given, where = "house config") {
    const next = given ?? {}
    if (next === null || typeof next !== "object" || Array.isArray(next)) {
      throw new Error(`${where}: \`docs.next\` must be an object`)
    }
    for (const key of Object.keys(next)) {
      if (!NextPageExtensions.KEYS.includes(key)) {
        throw new Error(`${where}: unknown key \`docs.next.${key}\``)
      }
    }
    if (next.pageExtensions !== undefined && typeof next.pageExtensions !== "boolean") {
      throw new Error(`${where}: \`docs.next.pageExtensions\` must be true or false`)
    }
    return { pageExtensions: next.pageExtensions === true }
  }

  static requireRoutes(next, routes, where = "house config") {
    if (next.pageExtensions && routes.under.length === 0) {
      throw new Error(
        `${where}: \`docs.next.pageExtensions\` needs \`docs.routes.under\` (the folders that ` +
          "hold routes, such as app); without it the guard would check nothing",
      )
    }
  }

  static markdownExtensions(configText) {
    const match = configText.match(NextPageExtensions.SETTING)
    if (!match) return []
    return [...match[1].matchAll(NextPageExtensions.MARKDOWN)].map((found) => found[1])
  }

  static read(root) {
    const file = NextPageExtensions.CONFIGS.find((name) => existsSync(join(root, name))) ?? null
    if (!file) return { file, state: "missing", extensions: [] }
    const text = readFileSync(join(root, file), "utf8")
    if (!NextPageExtensions.MENTION.test(text)) return { file, state: "default", extensions: [] }
    if (!NextPageExtensions.SETTING.test(text)) return { file, state: "unreadable", extensions: [] }
    return { file, state: "listed", extensions: NextPageExtensions.markdownExtensions(text) }
  }

  static specialDocs(files, routes) {
    return [...files]
      .filter((file) => /\.mdx?$/.test(file) && DocsRoutes.isRouteFile(file, routes))
      .sort()
  }

  static problems(root, files, routes) {
    const { file, state, extensions } = NextPageExtensions.read(root)
    const finding = (doc, message) => ({
      rule: NextPageExtensions.RULE,
      doc,
      name: NextPageExtensions.NAME,
      message,
    })
    if (state === "missing") {
      return [
        finding(
          "next.config",
          `docs.next.pageExtensions is on, but the root has no ${NextPageExtensions.CONFIGS.join(", ")}; ` +
            "run the check from the app's root or turn the guard off",
        ),
      ]
    }
    if (state === "unreadable") {
      return [
        finding(
          file,
          "pageExtensions is not a literal array, so the guard cannot read it; write it as one " +
            '(pageExtensions: ["ts", "tsx"]) or turn the guard off',
        ),
      ]
    }
    if (extensions.length === 0) return []
    return NextPageExtensions.specialDocs(files, routes).map((doc) => ({
      rule: NextPageExtensions.RULE,
      doc,
      name: posix.basename(doc),
      message: `would be served as a route: next.config pageExtensions includes ${extensions.join(", ")}`,
    }))
  }

  static status(root, next) {
    const { file, state, extensions } = NextPageExtensions.read(root)
    if (!next.pageExtensions) {
      return file
        ? `next guard: off (${file} found; set docs.next.pageExtensions to turn it on)`
        : null
    }
    if (state === "missing") return "next guard: on, but no next.config file at the root"
    if (state === "unreadable") return `next guard: on, but ${file} pageExtensions is unreadable`
    const served = extensions.length ? `serves ${extensions.join(", ")}` : "serves no Markdown"
    return `next guard: on (${file} ${served})`
  }
}
