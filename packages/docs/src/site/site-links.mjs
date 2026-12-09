import { posix } from "node:path"
import { DocsScope } from "../docs-scope.mjs"
import { SiteTree } from "./site-tree.mjs"

export class SiteLinks {
  static LINE = /:\d+(?:[-,]\d+)*$/
  static RELATIVE = /^(?:\.\.?\/)*[\w.@-]+(?:\/[\w.@-]+)*\.(?:md|[cm]?[jt]sx?)$/
  static IDENTIFIER = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?$/

  static href(fromPage, toPage, hash = "") {
    const rel = posix.relative(posix.dirname(fromPage), toPage) || posix.basename(toPage)
    return hash ? `${rel}#${hash}` : rel
  }

  static rootOf(page) {
    const depth = page.split("/").length - 1
    return "../".repeat(depth)
  }

  static dirPage(dir) {
    return dir === "" ? "index.html" : `${dir}/index.html`
  }

  static pathPattern(roots) {
    const names = roots.filter(Boolean).map((root) => root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    if (!names.length) return /^(?!)/
    return new RegExp(`^(?:${names.join("|")})(?:/[^\\s*{}<>|\`'"()]*)?$`)
  }

  static index(tree, { exists = () => false, scope = null, roots = [], extensions = [] } = {}) {
    const byFile = new Map()
    for (const page of tree.pages) {
      byFile.set(page.doc, page.page)
      if (page.source) byFile.set(page.source, page.page)
    }
    const dirs = new Set(SiteTree.directories(tree.pages).keys())
    const prefixes = new Set()
    for (const file of tree.files) {
      let dir = posix.dirname(file)
      while (dir !== "." && !prefixes.has(dir)) {
        prefixes.add(dir)
        dir = posix.dirname(dir)
      }
    }
    return {
      byFile,
      dirs,
      files: tree.files,
      prefixes,
      exists,
      scope,
      path: SiteLinks.pathPattern(roots),
      extensions,
    }
  }

  static pathRef(text, index) {
    if (!index.path.test(text)) return null
    const [pathPart, hash = ""] = text.split("#")
    const path = pathPart.replace(SiteLinks.LINE, "").replace(/\/+$/, "")
    return path ? { path, hash } : null
  }

  static candidates(path, extensions) {
    return [
      path,
      ...extensions.map((ext) => path + ext),
      `${path}.md`,
      ...extensions.map((ext) => `${path}/index${ext}`),
    ]
  }

  static resolvePath(path, index) {
    if (index.scope && !index.scope.some((dir) => DocsScope.within(path, dir))) {
      return { kind: "outside" }
    }
    const candidates = SiteLinks.candidates(path, index.extensions)
    const page = candidates.map((file) => index.byFile.get(file)).find(Boolean)
    if (page) return { kind: "page", page }
    if (index.dirs.has(path)) return { kind: "dir", page: SiteLinks.dirPage(path) }
    if (
      candidates.some((file) => index.files.has(file)) ||
      index.prefixes.has(path) ||
      index.exists(path)
    ) {
      return { kind: "file" }
    }
    return { kind: "missing" }
  }

  static relativeRef(text, dir, index) {
    if (!SiteLinks.RELATIVE.test(text)) return null
    const path = posix.normalize(posix.join(dir, text))
    if (path.startsWith("..")) return null
    const page = index.byFile.get(path)
    return page ? { kind: "page", page } : null
  }

  static symbolId(name) {
    return name
      .replace(/\(.*$/s, "")
      .trim()
      .replace(/[^\w$.-]+/g, "-")
  }

  static symbols(pages) {
    const symbols = new Map()
    for (const page of pages) {
      for (const heading of page.names) {
        const name = SiteLinks.symbolId(heading)
        if (!SiteLinks.IDENTIFIER.test(name) || name === "default") continue
        const list = symbols.get(name) ?? []
        if (!list.some((entry) => entry.page === page.page)) {
          list.push({ page: page.page, dir: page.dir, id: name })
        }
        symbols.set(name, list)
      }
    }
    return symbols
  }

  static symbolNames(text) {
    const name = text.replace(/\(.*\)$/s, "").trim()
    if (!SiteLinks.IDENTIFIER.test(name)) return []
    const owner = name.split(".")[0]
    return owner === name ? [name] : [name, owner]
  }

  static resolveSymbol(text, from, symbols) {
    for (const name of SiteLinks.symbolNames(text)) {
      const entries = symbols.get(name) ?? []
      const here = entries.find((entry) => entry.page === from.page)
      if (here) return here
      const near = entries.filter((entry) => entry.dir === from.dir)
      if (near.length === 1) return near[0]
      const global = /^[A-Z]/.test(name) || name.includes(".")
      if (global && entries.length === 1) return entries[0]
    }
    return null
  }
}
