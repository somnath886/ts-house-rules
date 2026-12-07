import { existsSync, readdirSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsScope } from "./docs-scope.mjs"

export class DocsTree {
  static order(a, b) {
    return a < b ? -1 : a > b ? 1 : 0
  }

  static walk(root, dir, config, out = []) {
    const abs = join(root, dir)
    if (!existsSync(abs)) return out
    const entries = readdirSync(abs, { withFileTypes: true }).sort((a, b) =>
      DocsTree.order(a.name, b.name),
    )
    for (const entry of entries) {
      if (entry.name.startsWith(".") || config.skipDirs.includes(entry.name)) continue
      const rel = dir ? posix.join(dir, entry.name) : entry.name
      if (DocsScope.isPrivate(rel, config)) continue
      if (entry.isDirectory()) DocsTree.walk(root, rel, config, out)
      else if (entry.isFile() && !DocsScope.ignored(rel, config)) out.push(rel)
    }
    return out
  }

  static files(root, config) {
    const seen = new Set()
    for (const dir of config.roots) {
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
    const docs = files
      .filter((file) => file.endsWith(".md"))
      .map((doc) => ({ doc, source: byStem.get(doc.slice(0, -3)) ?? null }))
    const docStems = new Set(docs.map((entry) => entry.doc.slice(0, -3)))
    const undocumented = sources.filter(
      (source) =>
        DocsScope.needsDoc(source, config) && !docStems.has(DocsScope.stem(source, config)),
    )
    const orphans = docs
      .filter(
        (entry) =>
          !entry.source &&
          !DocsScope.isGuide(entry.doc, config) &&
          !DocsScope.isStandalone(entry.doc, config),
      )
      .map((entry) => entry.doc)
    return {
      sources,
      docs: docs.filter((entry) => entry.source),
      undocumented,
      orphans,
      duplicates: DocsTree.duplicates(sources, config),
    }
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
