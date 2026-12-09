import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { createHighlighter } from "shiki"
import { SiteLinks } from "./site-links.mjs"

export class SiteMarkdown {
  static THEMES = { light: "github-light", dark: "github-dark" }
  static LANGS = ["ts", "tsx", "js", "jsx", "json", "jsonc", "bash", "sh", "yaml", "css", "html"]
  static HEADINGS = new Set(["h1", "h2", "h3", "h4"])
  static SCHEME = /^[a-z][a-z0-9+.-]*:/i

  static highlighter() {
    return createHighlighter({
      themes: Object.values(SiteMarkdown.THEMES),
      langs: SiteMarkdown.LANGS,
    })
  }

  static blocks(markdown) {
    return markdown
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter(Boolean)
  }

  static layer(markdown) {
    const block = SiteMarkdown.blocks(markdown).find((text) => text.startsWith("Layer:"))
    const match = block ? /^Layer:[^(]*\(([^)]*)\)/.exec(block) : null
    return match ? match[1].replace(/\s+/g, " ").trim() : null
  }

  static plain(text) {
    return text
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[`*_]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  }

  static summary(markdown, limit = 220) {
    const paragraph = SiteMarkdown.blocks(markdown).find(
      (block) => !/^(#|```|\||[-*] |>)/.test(block),
    )
    if (!paragraph) return ""
    const text = SiteMarkdown.plain(paragraph.replace(/^Layer:[^(]*\([^)]*\)\.?\s*/, ""))
    return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text
  }

  static textOf(node) {
    if (node.type === "text") return node.value
    return (node.children ?? []).map((child) => SiteMarkdown.textOf(child)).join("")
  }

  static slug(text) {
    return (
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "section"
    )
  }

  static headingId(node) {
    const code = SiteMarkdown.isSymbolHeading(node)
    const text = SiteMarkdown.textOf(node)
    const id = code
      ? SiteLinks.symbolId(SiteMarkdown.textOf(node.children[0]))
      : SiteMarkdown.slug(text)
    return { id, symbol: code, text }
  }

  static unique(ctx, id) {
    const seen = ctx.ids.get(id) ?? 0
    ctx.ids.set(id, seen + 1)
    return seen === 0 ? id : `${id}-${seen + 1}`
  }

  static highlight(node, ctx) {
    const code = node.children.find((child) => child.type === "element" && child.tagName === "code")
    if (!code || !ctx.highlighter) return node
    const className = (code.properties.className ?? []).find((name) =>
      String(name).startsWith("language-"),
    )
    const requested = className ? String(className).slice("language-".length) : "text"
    const lang = ctx.highlighter.getLoadedLanguages().includes(requested) ? requested : "text"
    const text = SiteMarkdown.textOf(code).replace(/\n$/, "")
    const root = ctx.highlighter.codeToHast(text, {
      lang,
      themes: SiteMarkdown.THEMES,
      defaultColor: false,
    })
    return SiteMarkdown.element(
      "div",
      ["codeblock"],
      [
        SiteMarkdown.element(
          "div",
          ["code-head"],
          [
            SiteMarkdown.element("span", ["code-lang"], [{ type: "text", value: requested }]),
            {
              type: "element",
              tagName: "button",
              properties: { type: "button", className: ["copy"], ariaLabel: "Copy code" },
              children: [{ type: "text", value: "Copy" }],
            },
          ],
        ),
        root.children[0],
      ],
    )
  }

  static element(tagName, className, children, properties = {}) {
    return { type: "element", tagName, properties: { ...properties, className }, children }
  }

  static isSymbolHeading(node) {
    const first = node.children[0]
    return Boolean(first && first.type === "element" && first.tagName === "code")
  }

  static sections(tree) {
    const out = []
    let current = null
    for (const child of tree.children) {
      if (child.type === "element" && child.tagName === "h2") {
        const kind = SiteMarkdown.isSymbolHeading(child)
          ? "sec-symbol"
          : `sec-${child.properties.id ?? "section"}`
        current = SiteMarkdown.element("section", ["sec", kind], [child])
        out.push(current)
      } else if (current && !(child.type === "element" && child.tagName === "h1")) {
        current.children.push(child)
      } else {
        current = null
        out.push(child)
      }
    }
    tree.children = out
  }

  static link(href, child, className) {
    return {
      type: "element",
      tagName: "a",
      properties: { href, className: className ? [className] : [] },
      children: [child],
    }
  }

  static codeLink(node, ctx) {
    const text = SiteMarkdown.textOf(node)
    const ref = SiteLinks.pathRef(text, ctx.index)
    if (ref) {
      const target = SiteLinks.resolvePath(ref.path, ctx.index)
      if (target.kind === "page" || target.kind === "dir") {
        return SiteMarkdown.link(SiteLinks.href(ctx.page, target.page, ref.hash), node, "ref")
      }
      if (target.kind === "missing") {
        ctx.missing.push(ref.path)
        node.properties.className = [...(node.properties.className ?? []), "gone"]
        node.properties.title = "No longer in the repository"
      }
      return node
    }
    const relative = SiteLinks.relativeRef(text, ctx.dir, ctx.index)
    if (relative) return SiteMarkdown.link(SiteLinks.href(ctx.page, relative.page), node, "ref")
    const symbol = SiteLinks.resolveSymbol(text, ctx, ctx.symbols)
    if (symbol)
      return SiteMarkdown.link(SiteLinks.href(ctx.page, symbol.page, symbol.id), node, "sym")
    return node
  }

  static rewriteHref(node, ctx) {
    const href = node.properties.href
    if (
      typeof href !== "string" ||
      !href ||
      href.startsWith("#") ||
      SiteMarkdown.SCHEME.test(href)
    ) {
      return
    }
    const [path, hash = ""] = href.split("#")
    const target = SiteLinks.relativeRef(path, ctx.dir, ctx.index)
    if (target) node.properties.href = SiteLinks.href(ctx.page, target.page, hash)
  }

  static visit(node, ctx) {
    const children = node.children ?? []
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i]
      if (child.type !== "element") continue
      if (child.tagName === "pre") {
        children[i] = SiteMarkdown.highlight(child, ctx)
        continue
      }
      if (SiteMarkdown.HEADINGS.has(child.tagName)) {
        const heading = SiteMarkdown.headingId(child)
        const id = SiteMarkdown.unique(ctx, heading.id)
        child.properties.id = id
        ctx.headings.push({
          depth: Number(child.tagName.slice(1)),
          text: heading.text,
          id,
          symbol: heading.symbol,
        })
        if (child.tagName !== "h1") {
          child.children.push(
            SiteMarkdown.element("a", ["anchor"], [{ type: "text", value: "#" }], {
              href: `#${id}`,
              ariaLabel: `Link to ${heading.text}`,
            }),
          )
        }
        continue
      }
      if (child.tagName === "a") {
        SiteMarkdown.rewriteHref(child, ctx)
        continue
      }
      if (child.tagName === "code") {
        children[i] = SiteMarkdown.codeLink(child, ctx)
        continue
      }
      SiteMarkdown.visit(child, ctx)
    }
  }

  static plugin(ctx) {
    return (tree) => {
      SiteMarkdown.visit(tree, ctx)
      SiteMarkdown.sections(tree)
    }
  }

  static context(page, shared) {
    return {
      page: page.page,
      dir: page.dir,
      index: shared.index,
      symbols: shared.symbols,
      highlighter: shared.highlighter,
      headings: [],
      missing: [],
      ids: new Map(),
    }
  }

  static render(markdown, ctx) {
    return renderToStaticMarkup(
      createElement(
        Markdown,
        { remarkPlugins: [remarkGfm], rehypePlugins: [[SiteMarkdown.plugin, ctx]], skipHtml: true },
        markdown,
      ),
    )
  }
}
