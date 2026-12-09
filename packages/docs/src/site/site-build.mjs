import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { DocsFindings } from "../docs-findings.mjs"
import { DocsExports } from "../docs-exports.mjs"
import { DocsTree } from "../docs-tree.mjs"
import { SiteClient } from "./site-client.mjs"
import { SiteConfig } from "./site-config.mjs"
import { SiteHtml } from "./site-html.mjs"
import { SiteLinks } from "./site-links.mjs"
import { SiteMarkdown } from "./site-markdown.mjs"
import { SiteTree } from "./site-tree.mjs"

export class SiteBuild {
  static MARKER = DocsTree.SITE_MARKER
  static MARKER_TEXT = "Created by @ts-house-rules/docs. Safe to delete.\n"

  static outDir(root, out = SiteConfig.OUT) {
    const abs = resolve(root, out)
    const rel = relative(resolve(root), abs)
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
      throw new Error(
        `Refusing to write the docs site to ${abs}: it must be a folder inside the repository.`,
      )
    }
    if (existsSync(abs) && readdirSync(abs).length && !existsSync(join(abs, SiteBuild.MARKER))) {
      throw new Error(
        `Refusing to replace ${abs}: it is not empty and was not created by the docs build.`,
      )
    }
    return abs
  }

  static write(out, rel, content) {
    const file = join(out, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }

  static read(root, pages) {
    return pages.map((entry) => ({
      entry,
      markdown: readFileSync(join(root, entry.doc), "utf8"),
    }))
  }

  static collect(root, config, site) {
    const tree = DocsTree.collect(root, config)
    const findings = DocsFindings.run(root, config, DocsExports.parser(), tree)
    const byPackage = site.packages.length > 0
    const packages = byPackage ? SiteTree.packages(root, site.packages, config) : []
    const scope = byPackage ? packages.map((pkg) => pkg.dir) : null
    const pages = SiteTree.pages(tree, config, scope)
    return { tree, findings, packages, scope, pages }
  }

  static sourceHref(root, source, sourceBase) {
    if (sourceBase) return `${sourceBase.replace(/\/+$/, "")}/${source}`
    return `vscode://file${resolve(root, source)}`
  }

  static cards(packages, sources, undocumented) {
    const rows = new Map(SiteTree.coverage(sources, undocumented).map((row) => [row.area, row]))
    return packages.map((pkg) => {
      const row = rows.get(pkg.dir) ?? { sources: 0, documented: 0 }
      return { ...pkg, sources: row.sources, documented: row.documented }
    })
  }

  static staleByPage(findings, pages) {
    const byDoc = new Map(pages.map((entry) => [entry.doc, entry.page]))
    const stale = new Map()
    for (const finding of findings) {
      const page = finding.rule === "stale" ? byDoc.get(finding.doc) : null
      if (page) stale.set(page, [...(stale.get(page) ?? []), finding.name])
    }
    return stale
  }

  static async build({ root, config, out = null, sourceBase = null, now = () => new Date() }) {
    const site = SiteConfig.resolve(root, config.site)
    const byPackage = site.packages.length > 0
    const target = SiteBuild.outDir(root, out ?? site.out)
    const base = sourceBase ?? site.sourceBase
    const { tree, findings, packages, scope, pages } = SiteBuild.collect(root, config, site)
    const undocumented = SiteTree.undocumented(findings)
    const sources = SiteTree.sources(tree, scope)
    const docs = SiteBuild.read(root, pages)
    const index = SiteLinks.index(
      { pages, files: new Set(tree.files) },
      {
        exists: (path) => existsSync(join(root, path)),
        scope: byPackage ? SiteTree.scope(site.packages) : null,
        roots: [...config.roots, ...config.guides, ...site.linkRoots],
        extensions: config.extensions,
      },
    )
    const symbols = SiteLinks.symbols(
      docs.map(({ entry, markdown }) => ({
        page: entry.page,
        dir: entry.dir,
        names: DocsExports.headings(markdown),
      })),
    )
    const staleByPage = SiteBuild.staleByPage(findings, pages)
    const highlighter = await SiteMarkdown.highlighter()
    const shared = { index, symbols, highlighter }
    const info = new Map()
    const missing = new Map()
    const files = []
    try {
      for (const { entry, markdown } of docs) {
        const ctx = SiteMarkdown.context(entry, shared)
        const body = SiteMarkdown.render(markdown, ctx)
        const layer = SiteMarkdown.layer(markdown)
        info.set(entry.page, { layer, summary: SiteMarkdown.summary(markdown) })
        for (const path of ctx.missing)
          missing.set(path, (missing.get(path) ?? new Set()).add(entry))
        files.push([
          entry.page,
          SiteHtml.docPage(site, {
            entry,
            layer,
            sourceHref: entry.source ? SiteBuild.sourceHref(root, entry.source, base) : null,
            body,
            headings: ctx.headings,
            stale: staleByPage.get(entry.page) ?? [],
            pkg: SiteTree.packageOf(entry.dir, packages),
          }),
        ])
      }
    } finally {
      highlighter.dispose()
    }
    const dirs = SiteTree.directories(pages)
    const cards = SiteBuild.cards(packages, sources, undocumented)
    for (const node of dirs.values()) {
      const pkg = SiteTree.packageOf(node.path, packages)
      if (byPackage ? pkg && node.path !== pkg.dir : node.path !== "") {
        files.push([SiteLinks.dirPage(node.path), SiteHtml.dirPage(site, node, dirs, info, pkg)])
      }
    }
    for (const card of cards) {
      const others = [...tree.files].filter(
        (file) => SiteTree.packageOf(file, [card]) && !file.endsWith(".md"),
      )
      files.push([
        SiteLinks.dirPage(card.dir),
        SiteHtml.packagePage(site, card, dirs, info, others),
      ])
      files.push([
        `assets/nav-${card.key}.js`,
        SiteHtml.dataScript("DOCS_NAV", SiteHtml.navData(dirs, SiteTree.top(dirs, card.dir))),
      ])
    }
    const inScope = new Set(sources)
    const scopedMissing = undocumented.filter((source) => inScope.has(source)).length
    const totals = {
      ...(byPackage ? { packages: packages.length } : {}),
      pages: pages.length,
      sources: sources.length,
      documented: sources.length - scopedMissing,
      undocumented: scopedMissing,
      stale: [...staleByPage.values()].reduce((sum, names) => sum + names.length, 0),
      findings: findings.length,
      missing: missing.size,
      builtAt: now()
        .toISOString()
        .replace(/\.\d+Z$/, "Z"),
    }
    files.push([
      "index.html",
      byPackage
        ? SiteHtml.packagesHome(site, totals, cards)
        : SiteHtml.treeHome(site, totals, dirs, info),
    ])
    files.push([
      "report.html",
      SiteHtml.report(site, {
        coverage: SiteTree.coverage(sources, undocumented, site.requiredDirs),
        findings,
        pages: new Map(pages.map((entry) => [entry.doc, entry])),
        missing,
      }),
    ])
    files.push(["assets/docs.css", SiteHtml.CSS])
    files.push(["assets/docs.js", SiteClient.script()])
    if (byPackage) {
      files.push([
        "assets/packages.js",
        SiteHtml.dataScript("DOCS_PACKAGES", SiteHtml.packagesData(cards)),
      ])
    } else {
      files.push(["assets/nav.js", SiteHtml.dataScript("DOCS_NAV", SiteHtml.navData(dirs))])
    }
    files.push([
      "assets/search.js",
      SiteHtml.dataScript("DOCS_SEARCH", SiteHtml.searchData(pages, symbols, packages)),
    ])
    rmSync(target, { recursive: true, force: true })
    mkdirSync(target, { recursive: true })
    SiteBuild.write(target, SiteBuild.MARKER, SiteBuild.MARKER_TEXT)
    for (const [rel, content] of files) SiteBuild.write(target, rel, content)
    return { out: target, totals, findings }
  }
}
