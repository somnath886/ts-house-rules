import { posix } from "node:path"
import { SiteClient } from "./site-client.mjs"
import { SiteLinks } from "./site-links.mjs"
import { SiteStyle } from "./site-style.mjs"
import { SiteTree } from "./site-tree.mjs"

export class SiteHtml {
  static ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }
  static ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    package: '<path d="m21 8-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  }
  static CSS = SiteStyle.css()
  static REPORTED = ["stale", "parse", "nodoc"]

  static escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => SiteHtml.ENTITIES[char])
  }

  static icon(name, className = "icon") {
    return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SiteHtml.ICONS[name]}</svg>`
  }

  static byPackage(site) {
    return site.packages.length > 0
  }

  static scripts(site, root, pkg) {
    const e = SiteHtml.escape
    if (!SiteHtml.byPackage(site)) return `<script src="${e(root)}assets/nav.js"></script>\n`
    const nav = pkg ? `<script src="${e(root)}assets/nav-${e(pkg.key)}.js"></script>\n` : ""
    return `<script src="${e(root)}assets/packages.js"></script>\n${nav}`
  }

  static navLabel(site, pkg) {
    if (!SiteHtml.byPackage(site)) return "Files"
    return pkg ? "Package files" : "Packages"
  }

  static shell(site, { page, title, body, toc = "", pkg = null }) {
    const root = SiteLinks.rootOf(page)
    const e = SiteHtml.escape
    const icon = SiteHtml.icon
    const scope = pkg ? ` data-package="${e(pkg.key)}"` : ""
    return `<!doctype html>
<html lang="en" data-root="${e(root)}" data-page="${e(page)}"${scope}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)} · ${e(site.name)} docs</title>
<script>${SiteClient.boot()}</script>
<link rel="stylesheet" href="${e(root)}assets/docs.css">
</head>
<body>
<header class="top">
<button id="menu" class="icon-btn menu-btn" type="button" aria-label="Toggle the file tree">${icon("menu")}</button>
<a class="brand" href="${e(root)}index.html"><span class="logo">{}</span><span class="brand-text">${e(site.name)} <span class="brand-sub">docs</span></span></a>
<div class="search">${icon("search")}<input id="search" type="search" placeholder="Search docs" aria-label="Search files and symbols" autocomplete="off" spellcheck="false"><kbd class="kbd">⌘K</kbd><div id="results" hidden></div></div>
<div class="top-links"><a href="${e(root)}report.html">${icon("chart")}<span>Report</span></a><button id="theme" class="icon-btn theme-btn" type="button" aria-label="Toggle dark mode">${icon("sun", "icon sun")}${icon("moon", "icon moon")}</button></div>
</header>
<div class="layout">
<nav id="nav" aria-label="${SiteHtml.navLabel(site, pkg)}"></nav>
<main id="main">${body}</main>
<aside class="toc">${toc}</aside>
</div>
<div id="backdrop" class="backdrop"></div>
${SiteHtml.scripts(site, root, pkg)}<script src="${e(root)}assets/search.js"></script>
<script src="${e(root)}assets/docs.js"></script>
</body>
</html>
`
  }

  static crumbs(site, page, dir, pkg = null) {
    const e = SiteHtml.escape
    const parts = dir === "" || dir === "." ? [] : dir.split("/")
    const links = [
      `<a href="${e(SiteLinks.href(page, "index.html"))}">${SiteHtml.byPackage(site) ? "Packages" : "root"}</a>`,
    ]
    const inside = pkg && (dir === pkg.dir || dir.startsWith(`${pkg.dir}/`))
    if (inside) {
      links.push(
        `<a href="${e(SiteLinks.href(page, SiteLinks.dirPage(pkg.dir)))}">${e(pkg.name)}</a>`,
      )
    }
    const skip = inside ? pkg.dir.split("/").length : 0
    parts.forEach((part, index) => {
      if (index < skip) return
      const target = SiteLinks.dirPage(parts.slice(0, index + 1).join("/"))
      links.push(`<a href="${e(SiteLinks.href(page, target))}">${e(part)}</a>`)
    })
    return `<nav class="crumbs" aria-label="Breadcrumbs">${links.join('<span class="sep" aria-hidden="true">/</span>')}</nav>`
  }

  static toc(headings) {
    const e = SiteHtml.escape
    const items = headings
      .filter((heading) => heading.depth === 2 || heading.depth === 3)
      .map(
        (heading) =>
          `<li class="d${heading.depth}${heading.symbol ? " sym" : ""}"><a href="#${e(heading.id)}">${e(heading.text)}</a></li>`,
      )
    return items.length ? `<p class="toc-title">On this page</p><ul>${items.join("")}</ul>` : ""
  }

  static tone(site, text) {
    if (text.trim().split(/\s+/).length > 2) return "neutral"
    const match = site.tones.find(([pattern]) => pattern.test(text))
    return match ? match[1] : "neutral"
  }

  static chip(text, tone) {
    return `<span class="chip chip-${tone}">${SiteHtml.escape(text)}</span>`
  }

  static chips(site, layer, limit = 4) {
    if (!layer) return []
    return layer
      .replace(/`/g, "")
      .split(/[,;]\s*/)
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, limit)
      .map((part) => SiteHtml.chip(part, SiteHtml.tone(site, part)))
  }

  static docPage(site, { entry, layer, sourceHref, body, headings, stale, pkg = null }) {
    const e = SiteHtml.escape
    const tags = [
      entry.guide ? SiteHtml.chip("guide", "violet") : "",
      ...SiteHtml.chips(site, layer),
      !entry.source && !entry.guide ? SiteHtml.chip("no source file", "neutral") : "",
    ].join("")
    const source = entry.source
      ? `<a class="source-btn" href="${e(sourceHref)}" title="Open the source file">${SiteHtml.icon("code")}<span>${e(entry.source)}</span></a>`
      : `<span class="source-btn">${SiteHtml.icon("file")}<span>${e(entry.doc)}</span></span>`
    const warning = stale.length
      ? `<div class="callout" role="note">${SiteHtml.icon("alert")}<div><strong>Stale headings</strong><p>${stale.map((name) => `<code>${e(name)}</code>`).join(", ")} ${stale.length === 1 ? "is" : "are"} not exported by the source.</p></div></div>`
      : ""
    const head = `<div class="meta">${tags}${source}</div>${warning}`
    const article = body.includes("</h1>")
      ? body.replace("</h1>", () => `</h1>${head}`)
      : `${head}${body}`
    return SiteHtml.shell(site, {
      page: entry.page,
      title: entry.title,
      body: `${SiteHtml.crumbs(site, entry.page, entry.dir, pkg)}<article class="doc">${article}</article>`,
      toc: SiteHtml.toc(headings),
      pkg,
    })
  }

  static count(dirs, path) {
    const node = dirs.get(path)
    if (!node) return 0
    return (
      node.pages.length + [...node.dirs].reduce((sum, dir) => sum + SiteHtml.count(dirs, dir), 0)
    )
  }

  static plural(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`
  }

  static folderCards(page, node, dirs) {
    const e = SiteHtml.escape
    return [...node.dirs]
      .sort()
      .map((dir) => {
        const child = dirs.get(dir)
        const preview = [...child.dirs]
          .sort()
          .slice(0, 4)
          .map((sub) => posix.basename(sub))
          .join(" · ")
        return `<a class="card" href="${e(SiteLinks.href(page, SiteLinks.dirPage(dir)))}"><span class="card-icon">${SiteHtml.icon("folder")}</span><span class="card-body"><span class="card-title">${e(posix.basename(dir))}</span><span class="card-meta">${SiteHtml.plural(SiteHtml.count(dirs, dir), "page")}</span>${preview ? `<span class="card-sub">${e(preview)}</span>` : ""}</span></a>`
      })
      .join("")
  }

  static fileRows(site, page, pages, info) {
    const e = SiteHtml.escape
    return [...pages]
      .sort((a, b) => (a.title < b.title ? -1 : 1))
      .map((entry) => {
        const meta = info.get(entry.page) ?? {}
        const summary = meta.summary ? `<span class="row-sub">${e(meta.summary)}</span>` : ""
        const tags = SiteHtml.chips(site, meta.layer, 3).join("")
        return `<li><a class="row" href="${e(SiteLinks.href(page, entry.page))}">${SiteHtml.icon("file")}<span class="row-main"><span class="row-title">${e(entry.title)}</span>${summary}</span><span class="row-tags">${tags}</span></a></li>`
      })
      .join("")
  }

  static listing(site, page, node, dirs, info) {
    const cards = SiteHtml.folderCards(page, node, dirs)
    const rows = SiteHtml.fileRows(site, page, node.pages, info)
    return [
      cards ? `<h2 class="list-h">Folders</h2><div class="cards">${cards}</div>` : "",
      rows ? `<h2 class="list-h">Files</h2><ul class="rows">${rows}</ul>` : "",
    ].join("")
  }

  static dirPage(site, node, dirs, info, pkg = null) {
    const page = SiteLinks.dirPage(node.path)
    const parent = node.path.includes("/") ? posix.dirname(node.path) : ""
    const parts = [SiteHtml.plural(SiteHtml.count(dirs, node.path), "page")]
    if (node.dirs.size) parts.push(SiteHtml.plural(node.dirs.size, "folder"))
    const head = `<header class="page-head"><div class="eyebrow">Folder</div><h1>${SiteHtml.escape(node.path)}/</h1><p class="lead">${parts.join(" · ")}</p></header>`
    const body = `${SiteHtml.crumbs(site, page, parent, pkg)}<article class="doc">${head}${SiteHtml.listing(site, page, node, dirs, info)}</article>`
    return SiteHtml.shell(site, { page, title: `${node.path}/`, body, pkg })
  }

  static percent(part, whole) {
    return whole ? `${Math.round((part / whole) * 100)}%` : "–"
  }

  static stat(label, value, { href = null, icon = "pulse", tone = "blue" } = {}) {
    const e = SiteHtml.escape
    const inner = `<span class="stat-icon tone-${tone}">${SiteHtml.icon(icon)}</span><span class="stat-value">${e(value)}</span><span class="stat-label">${e(label)}</span>`
    return href
      ? `<a class="stat" href="${e(href)}">${inner}</a>`
      : `<div class="stat">${inner}</div>`
  }

  static coverageLine(card) {
    if (!card.sources) return "No source files"
    return `${SiteHtml.plural(card.sources, "source file")} · ${card.documented} documented (${SiteHtml.percent(card.documented, card.sources)})`
  }

  static packageCard(page, card) {
    const e = SiteHtml.escape
    const desc = card.description ? `<span class="card-desc">${e(card.description)}</span>` : ""
    return `<a class="card pkg-card" href="${e(SiteLinks.href(page, SiteLinks.dirPage(card.dir)))}"><span class="card-icon">${SiteHtml.icon("package")}</span><span class="card-body"><span class="card-title">${e(card.name)}</span>${desc}<span class="card-meta">${e(SiteHtml.coverageLine(card))}</span></span></a>`
  }

  static packagePage(site, card, dirs, info, files = []) {
    const e = SiteHtml.escape
    const page = SiteLinks.dirPage(card.dir)
    const top = SiteTree.top(dirs, card.dir)
    const node = dirs.get(top)
    const where =
      node && top !== card.dir
        ? ` · showing <code>${e(top.slice(card.dir.length + 1))}/</code>`
        : ""
    const desc = card.description ? `<p class="lead">${e(card.description)}</p>` : ""
    const head = `<header class="page-head"><div class="eyebrow">Package</div><h1>${e(card.name)}</h1>${desc}<p class="built">${e(SiteHtml.coverageLine(card))}${where}</p></header>`
    const rows = files
      .map(
        (file) =>
          `<li><span class="row">${SiteHtml.icon("file")}<span class="row-main"><span class="row-title">${e(file.slice(card.dir.length + 1))}</span></span><span class="row-tags"></span></span></li>`,
      )
      .join("")
    const empty = `<p>No documented source files.</p>${rows ? `<h2 class="list-h">Files</h2><ul class="rows">${rows}</ul>` : ""}`
    const listing = node ? SiteHtml.listing(site, page, node, dirs, info) : empty
    const body = `${SiteHtml.crumbs(site, page, "")}<article class="doc">${head}${listing}</article>`
    return SiteHtml.shell(site, { page, title: card.name, body, pkg: card })
  }

  static treeHome(site, totals, dirs, info) {
    const page = "index.html"
    const stats = [
      SiteHtml.stat("documented pages", totals.pages, { icon: "book", tone: "violet" }),
      SiteHtml.stat("source coverage", SiteHtml.percent(totals.documented, totals.sources), {
        href: "report.html#coverage",
        icon: "chart",
        tone: "green",
      }),
      SiteHtml.stat("stale headings", totals.stale, {
        href: "report.html#stale",
        icon: "alert",
        tone: "amber",
      }),
      SiteHtml.stat("removed paths cited", totals.missing, {
        href: "report.html#missing",
        icon: "link",
        tone: "blue",
      }),
    ].join("")
    const hero = `<section class="hero"><div class="eyebrow">Code documentation</div><h1>${SiteHtml.escape(site.name)} docs</h1><p class="lead">Every source file's sibling <code>.md</code>, cross-linked and searchable. Press <kbd>⌘K</kbd> or <kbd>/</kbd> to jump to any file or symbol.</p><p class="built">Built ${SiteHtml.escape(totals.builtAt)}</p></section>`
    const body = `<article class="doc">${hero}<div class="stats">${stats}</div>${SiteHtml.listing(site, page, dirs.get(""), dirs, info)}</article>`
    return SiteHtml.shell(site, { page, title: "Home", body })
  }

  static packagesHome(site, totals, cards) {
    const page = "index.html"
    const e = SiteHtml.escape
    const summary = [
      SiteHtml.plural(cards.length, "package"),
      SiteHtml.plural(totals.pages, "page"),
      `${SiteHtml.percent(totals.documented, totals.sources)} documented`,
      SiteHtml.plural(totals.stale, "stale heading"),
    ].join(" · ")
    const hero = `<section class="hero"><div class="eyebrow">Package documentation</div><h1>${e(site.name)}</h1><p class="lead">Pick a package to browse its file tree. Press <kbd>⌘K</kbd> or <kbd>/</kbd> to search every package's files and symbols.</p><p class="built">${e(summary)} · <a href="report.html">Report</a> · Built ${e(totals.builtAt)}</p></section>`
    const list = cards.map((card) => SiteHtml.packageCard(page, card)).join("")
    const body = `<article class="doc">${hero}<div class="cards pkg-cards">${list}</div></article>`
    return SiteHtml.shell(site, { page, title: "Packages", body })
  }

  static pageLink(page, entry) {
    return `<a href="${SiteHtml.escape(SiteLinks.href(page, entry.page))}">${SiteHtml.escape(entry.source ?? entry.doc)}</a>`
  }

  static group(path) {
    return path.split("/").slice(0, 3).join("/")
  }

  static bar(part, whole) {
    const value = whole ? Math.round((part / whole) * 100) : 0
    return `<div class="bar-cell"><div class="bar"><span style="width: ${value}%"></span></div><span class="pct">${SiteHtml.percent(part, whole)}</span></div>`
  }

  static details(title, count, items) {
    return `<details><summary>${SiteHtml.escape(title)}<span class="count">${count}</span></summary><ul>${items}</ul></details>`
  }

  static inline(text) {
    return text
      .split("`")
      .map((part, index) =>
        index % 2
          ? `<code>${SiteHtml.escape(part)}</code>`
          : part.replace(/[&<>]/g, (char) => SiteHtml.ENTITIES[char]),
      )
      .join("")
  }

  static coverageNote(site) {
    return SiteHtml.inline(
      site.coverageNote ??
        `Source files with a sibling \`.md\`, per area. Every source needs one: \`${site.checkCommand}\` fails on a missing doc.`,
    )
  }

  static findingLink(page, finding, pages) {
    const entry = pages.get(finding.doc)
    const label = entry ? (entry.source ?? entry.doc) : finding.doc
    if (!entry) return `<code>${SiteHtml.escape(label)}</code>`
    return SiteHtml.pageLink(page, entry)
  }

  static byDoc(findings) {
    const groups = new Map()
    for (const finding of findings) {
      groups.set(finding.doc, [...(groups.get(finding.doc) ?? []), finding])
    }
    return groups
  }

  static otherFindings(page, findings, pages) {
    const byRule = new Map()
    for (const finding of findings) {
      byRule.set(finding.rule, [...(byRule.get(finding.rule) ?? []), finding])
    }
    return [...byRule.entries()]
      .map(([rule, list]) =>
        SiteHtml.details(
          rule,
          list.length,
          list
            .map(
              (finding) =>
                `<li>${SiteHtml.findingLink(page, finding, pages)} <code>${SiteHtml.escape(finding.name)}</code>: ${SiteHtml.escape(finding.message)}</li>`,
            )
            .join(""),
        ),
      )
      .join("")
  }

  static report(site, report) {
    const page = "report.html"
    const e = SiteHtml.escape
    const required = site.requiredDirs.length > 0
    const check = `<code>${e(site.checkCommand)}</code>`
    const pages = report.pages
    const of = (rule) => report.findings.filter((finding) => finding.rule === rule)
    const staleFindings = of("stale")
    const parseFindings = of("parse")
    const undocumentedSources = SiteTree.undocumented(report.findings)
    const others = report.findings.filter((finding) => !SiteHtml.REPORTED.includes(finding.rule))
    const sources = report.coverage.reduce((sum, row) => sum + row.sources, 0)
    const documented = report.coverage.reduce((sum, row) => sum + row.documented, 0)
    const stats = [
      SiteHtml.stat("source coverage", SiteHtml.percent(documented, sources), {
        href: "#coverage",
        icon: "chart",
        tone: "green",
      }),
      SiteHtml.stat("stale headings", staleFindings.length, {
        href: "#stale",
        icon: "alert",
        tone: "amber",
      }),
      SiteHtml.stat("undocumented sources", undocumentedSources.length, {
        href: "#undocumented",
        icon: "file",
        tone: "violet",
      }),
      SiteHtml.stat("removed paths cited", report.missing.size, {
        href: "#missing",
        icon: "link",
        tone: "blue",
      }),
    ].join("")
    const coverage = report.coverage
      .map(
        (row) =>
          `<tr><td><code>${e(row.area)}</code></td><td class="num">${row.sources}</td><td class="num">${row.documented}</td><td>${SiteHtml.bar(row.documented, row.sources)}</td>${required ? `<td class="num">${row.requiredMissing || ""}</td>` : ""}</tr>`,
      )
      .join("")
    const staleRows = [...SiteHtml.byDoc(staleFindings).entries()]
      .map(([doc, list]) => {
        const entry = pages.get(doc)
        const href = entry ? e(SiteLinks.href(page, entry.page)) : null
        const title = e(entry ? (entry.source ?? entry.doc) : doc)
        const names = list.map((finding) => `<code>${e(finding.name)}</code>`).join(", ")
        const inner = `${SiteHtml.icon("alert")}<span class="row-main"><span class="row-title">${title}</span><span class="row-sub">${names}</span></span><span class="row-tags"></span>`
        return href
          ? `<li><a class="row" href="${href}">${inner}</a></li>`
          : `<li><span class="row">${inner}</span></li>`
      })
      .join("")
    const stale = staleRows
      ? `<ul class="rows">${staleRows}</ul>`
      : "<p>None. Every <code>## &#96;Name&#96;</code> heading names an export.</p>"
    const unparsed = parseFindings.length
      ? `<h3>Sources that could not be parsed</h3><ul>${parseFindings.map((finding) => `<li>${SiteHtml.findingLink(page, finding, pages)}: ${e(finding.message)}</li>`).join("")}</ul>`
      : ""
    const byArea = new Map()
    for (const source of undocumentedSources) {
      const area = posix.dirname(source)
      byArea.set(area, [...(byArea.get(area) ?? []), source])
    }
    const undocumented = [...byArea.entries()]
      .map(([area, files]) =>
        SiteHtml.details(
          area,
          files.length,
          files.map((file) => `<li><code>${e(file)}</code></li>`).join(""),
        ),
      )
      .join("")
    const other = others.length
      ? `<h2 id="findings">Other findings</h2><p>Everything else ${check} reports, by rule, before its baseline is applied.</p>${SiteHtml.otherFindings(page, others, pages)}`
      : ""
    const groups = new Map()
    for (const [path, entries] of report.missing) {
      const key = SiteHtml.group(path)
      groups.set(key, [...(groups.get(key) ?? []), [path, entries]])
    }
    const missing = [...groups.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([key, paths]) => {
        const items = paths
          .sort((a, b) => (a[0] < b[0] ? -1 : 1))
          .map(
            ([path, entries]) =>
              `<li><code class="gone">${e(path)}</code> cited by ${[...entries].map((entry) => SiteHtml.pageLink(page, entry)).join(", ")}</li>`,
          )
          .join("")
        return SiteHtml.details(key, paths.length, items)
      })
      .join("")
    const body = `<article class="doc"><header class="page-head"><div class="eyebrow">Health</div><h1>Documentation report</h1><p class="lead">How much of the code is documented, and where the docs have drifted from it.</p></header>
<div class="stats">${stats}</div>
<h2 id="coverage">Coverage</h2><p>${SiteHtml.coverageNote(site)}</p>
<div class="scroll"><table><thead><tr><th>Area</th><th class="num">Sources</th><th class="num">Documented</th><th>Coverage</th>${required ? '<th class="num">Required, missing</th>' : ""}</tr></thead><tbody>${coverage}</tbody></table></div>
<h2 id="stale">Stale headings</h2><p>Headings of the form <code>## &#96;Name&#96;</code> whose name the source no longer exports (or, for <code>Class.member</code>, a member the class no longer has). ${check} fails on these.</p>${stale}${unparsed}
<h2 id="undocumented">Undocumented sources</h2><p>${undocumentedSources.length} source files have no sibling <code>.md</code>.</p>${undocumented}
${other}<h2 id="missing">Paths no longer in the repository</h2><p>Repo paths cited in backticks that do not exist. Almost all are deliberate history ("Port of", "Formerly", "Split out of"), so they are listed, not failed.</p>${missing}
</article>`
    return SiteHtml.shell(site, { page, title: "Report", body })
  }

  static navData(dirs, path = "") {
    const node = dirs.get(path)
    if (!node) return { n: path === "" ? "" : posix.basename(path), p: path, d: [], f: [] }
    return {
      n: path === "" ? "" : posix.basename(path),
      p: path,
      d: [...node.dirs].sort().map((dir) => SiteHtml.navData(dirs, dir)),
      f: [...node.pages]
        .sort((a, b) => (a.title < b.title ? -1 : 1))
        .map((entry) => ({ n: entry.title, h: entry.page })),
    }
  }

  static packagesData(cards) {
    return cards.map((card) => ({ k: card.key, n: card.name, h: SiteLinks.dirPage(card.dir) }))
  }

  static searchData(entries, symbols, packages = []) {
    const where = (entry) => {
      const path = entry.source ?? entry.doc
      if (!packages.length) return [path]
      const pkg = SiteTree.packageOf(path, packages)
      return pkg ? [path.slice(pkg.dir.length + 1), pkg.name] : [path, ""]
    }
    const rows = entries.map((entry) => [
      entry.title,
      entry.page,
      entry.guide ? "guide" : "file",
      ...where(entry),
    ])
    const byPage = new Map(entries.map((entry) => [entry.page, entry]))
    for (const [name, list] of symbols) {
      for (const symbol of list) {
        const entry = byPage.get(symbol.page)
        rows.push([name, `${symbol.page}#${symbol.id}`, "symbol", ...where(entry)])
      }
    }
    return rows
  }

  static dataScript(name, value) {
    return `window.${name} = ${JSON.stringify(value)}\n`
  }
}
