import { existsSync, readdirSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsScope } from "./docs-scope.mjs"

export class DocsTree {
  static SITE_MARKER = ".docs-site"

  static order(a, b) {
    return a < b ? -1 : a > b ? 1 : 0
  }

  static isSiteOutput(root, rel, config) {
    const out = config.site?.out
    if (out && DocsScope.within(rel, out)) return true
    return existsSync(join(root, rel, DocsTree.SITE_MARKER))
  }

  static walk(root, dir, config, out = []) {
    const abs = join(root, dir)
    if (!existsSync(abs)) return out
    if (dir && DocsTree.isSiteOutput(root, dir, config)) return out
    const entries = readdirSync(abs, { withFileTypes: true }).sort((a, b) =>
      DocsTree.order(a.name, b.name),
    )
    for (const entry of entries) {
      if (entry.name.startsWith(".") || config.skipDirs.includes(entry.name)) continue
      const rel = dir ? posix.join(dir, entry.name) : entry.name
      if (DocsScope.isPrivate(rel, config)) continue
      if (entry.isDirectory()) {
        if (!DocsTree.isSiteOutput(root, rel, config)) DocsTree.walk(root, rel, config, out)
      } else if (entry.isFile() && !DocsScope.ignored(rel, config)) out.push(rel)
    }
    return out
  }

  static files(root, config) {
    const seen = new Set()
    for (const dir of [...config.roots, ...config.guides]) {
      for (const file of DocsTree.walk(root, dir, config)) seen.add(file)
    }
    return [...seen].sort(DocsTree.order)
  }

  static collect(root, config) {
    const files = DocsTree.files(root, config)
    const sources = files.filter(
      (file) => DocsScope.isSource(file, config) && !DocsScope.isGuide(file, config),
    )
    const byStem = new Map(sources.map((source) => [DocsScope.stem(source, config), source]))
    const pages = files
      .filter((file) => file.endsWith(".md"))
      .map((doc) => ({
        doc,
        source: byStem.get(doc.slice(0, -3)) ?? null,
        guide: DocsScope.isGuide(doc, config),
      }))
    const docStems = new Set(pages.map((entry) => entry.doc.slice(0, -3)))
    const undocumented = sources.filter(
      (source) =>
        DocsScope.needsDoc(source, config) && !docStems.has(DocsScope.stem(source, config)),
    )
    const orphans = pages
      .filter(
        (entry) => !entry.source && !entry.guide && !DocsScope.isStandalone(entry.doc, config),
      )
      .map((entry) => entry.doc)
    const duplicates = DocsTree.duplicates(sources, config)
    return {
      files,
      sources,
      docs: pages
        .filter((entry) => entry.source)
        .map((entry) => ({ doc: entry.doc, source: entry.source })),
      pages,
      undocumented,
      orphans,
      duplicates,
      shadowed: DocsTree.shadowed(duplicates, byStem, docStems, config),
    }
  }

  static shadowed(duplicates, byStem, docStems, config) {
    const out = []
    for (const group of duplicates) {
      const stem = DocsScope.stem(group[0], config)
      if (!docStems.has(stem)) continue
      const paired = byStem.get(stem)
      for (const source of group) {
        if (source !== paired && DocsScope.needsDoc(source, config)) out.push(source)
      }
    }
    return out
  }

  static duplicates(sources, config) {
    const byStem = new Map()
    for (const source of sources) {
      const stem = DocsScope.stem(source, config)
      byStem.set(stem, [...(byStem.get(stem) ?? []), source])
    }
    return [...byStem.values()].filter((group) => group.length > 1)
  }

  static area(file) {
    const parts = file.split("/")
    return parts.length > 2 ? parts.slice(0, 2).join("/") : parts[0]
  }
}
