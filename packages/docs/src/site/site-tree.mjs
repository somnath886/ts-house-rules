import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsRoutes } from "../docs-routes.mjs"
import { DocsScope } from "../docs-scope.mjs"
import { DocsTree } from "../docs-tree.mjs"

export class SiteTree {
  static EACH = "/*"

  static manifest(root, dir) {
    const file = join(root, dir, "package.json")
    if (!existsSync(file)) return null
    const manifest = JSON.parse(readFileSync(file, "utf8"))
    const key = posix.basename(dir)
    return {
      key,
      dir,
      name: typeof manifest.name === "string" ? manifest.name : key,
      description: typeof manifest.description === "string" ? manifest.description : "",
    }
  }

  static packageDirs(root, pattern) {
    if (!pattern.endsWith(SiteTree.EACH)) return [pattern]
    const base = pattern.slice(0, -SiteTree.EACH.length)
    const abs = join(root, base)
    if (!existsSync(abs)) return []
    return readdirSync(abs, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort()
      .map((name) => posix.join(base, name))
  }

  static packages(root, patterns, config) {
    const found = []
    for (const pattern of patterns) {
      const matched = SiteTree.packageDirs(root, pattern)
        .map((dir) => SiteTree.manifest(root, dir))
        .filter(Boolean)
      if (!matched.length) {
        throw new Error(
          `docs.site.packages: ${JSON.stringify(pattern)} matches no folder with a package.json`,
        )
      }
      found.push(...matched)
    }
    const keys = new Set()
    for (const pkg of found) {
      if (keys.has(pkg.key)) {
        throw new Error(`docs.site.packages: two packages share the folder name ${pkg.key}`)
      }
      keys.add(pkg.key)
      if (!config.roots.some((dir) => DocsScope.within(pkg.dir, dir))) {
        throw new Error(
          `docs.site.packages: ${pkg.dir} is outside docs.roots, so its docs are never checked; ` +
            "add it to docs.roots",
        )
      }
    }
    return found
  }

  static scope(patterns) {
    return patterns.map((pattern) =>
      pattern.endsWith(SiteTree.EACH) ? pattern.slice(0, -SiteTree.EACH.length) : pattern,
    )
  }

  static packageOf(path, packages) {
    return packages.find((pkg) => DocsScope.within(path, pkg.dir)) ?? null
  }

  static top(dirs, path) {
    let node = dirs.get(path)
    while (node && node.dirs.size === 1 && !node.pages.length) node = dirs.get([...node.dirs][0])
    return node ? node.path : path
  }

  static walkOrder(dirs) {
    const rank = (path) => {
      const index = dirs.findIndex((dir) => DocsScope.within(path, dir))
      return index === -1 ? dirs.length : index
    }
    return (a, b) => {
      const byRoot = rank(a) - rank(b)
      if (byRoot) return byRoot
      const left = a.split("/")
      const right = b.split("/")
      for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
        const order = DocsTree.order(left[i], right[i])
        if (order) return order
      }
      return left.length - right.length
    }
  }

  static pages(tree, config, scope = null) {
    const order = SiteTree.walkOrder(scope ?? [...config.roots, ...config.guides])
    return tree.pages
      .filter((entry) => !scope || scope.some((dir) => DocsScope.within(entry.doc, dir)))
      .sort((a, b) => order(a.doc, b.doc))
      .map((entry) => {
        const file = entry.source ?? entry.doc
        return {
          page: `${file}.html`,
          doc: entry.doc,
          source: entry.source,
          title: DocsRoutes.title(file, config.routes),
          dir: posix.dirname(file),
          guide: entry.guide,
        }
      })
  }

  static sources(tree, scope = null) {
    return tree.sources.filter(
      (source) => !scope || scope.some((dir) => DocsScope.within(source, dir)),
    )
  }

  static undocumented(findings) {
    return findings
      .filter((finding) => finding.rule === "nodoc")
      .map((finding) => posix.join(posix.dirname(finding.doc), finding.name))
  }

  static ensure(dirs, path) {
    if (dirs.has(path)) return dirs.get(path)
    const node = { path, dirs: new Set(), pages: [] }
    dirs.set(path, node)
    if (path !== "") {
      const parent = posix.dirname(path)
      SiteTree.ensure(dirs, parent === "." ? "" : parent).dirs.add(path)
    }
    return node
  }

  static directories(pages) {
    const dirs = new Map()
    SiteTree.ensure(dirs, "")
    for (const page of pages)
      SiteTree.ensure(dirs, page.dir === "." ? "" : page.dir).pages.push(page)
    return dirs
  }

  static coverage(sources, undocumented, requiredDirs = []) {
    const missing = new Set(undocumented)
    const rows = new Map()
    for (const source of sources) {
      const key = DocsTree.area(source)
      const row = rows.get(key) ?? { area: key, sources: 0, documented: 0, requiredMissing: 0 }
      row.sources += 1
      if (!missing.has(source)) row.documented += 1
      else if (requiredDirs.some((dir) => DocsScope.within(source, dir))) row.requiredMissing += 1
      rows.set(key, row)
    }
    return [...rows.values()].sort((a, b) => (a.area < b.area ? -1 : 1))
  }
}
