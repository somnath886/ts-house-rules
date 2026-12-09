export class DocsSections {
  static FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/
  static HEADING = /^(#{1,6})\s+(.*)$/
  static TOP_ITEM = /^(?:[-*+]|\d+[.)])\s+(.*)$/
  static SPAN = /`([^`\n]+)`/g
  static DECLARED = /^\s*(?:export\s+)?(?:declare\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)/
  static CONSTANTS = "Constants"
  static LANGUAGES = new Set([
    "ts",
    "tsx",
    "mts",
    "cts",
    "typescript",
    "js",
    "jsx",
    "mjs",
    "cjs",
    "javascript",
  ])

  static items(markdown) {
    const items = []
    let fence = null
    for (const text of markdown.split(/\r?\n/)) {
      const marker = text.match(DocsSections.FENCE)
      if (fence) {
        const closes =
          marker &&
          !marker[2] &&
          marker[1][0] === fence.marker[0] &&
          marker[1].length >= fence.marker.length
        if (closes) {
          items.push({ kind: "code", lang: fence.lang, text: fence.lines.join("\n") })
          fence = null
        } else fence.lines.push(text)
        continue
      }
      if (marker) {
        fence = { marker: marker[1], lang: marker[2].toLowerCase(), lines: [] }
        continue
      }
      const heading = text.match(DocsSections.HEADING)
      if (heading)
        items.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() })
      else items.push({ kind: "line", text })
    }
    if (fence) items.push({ kind: "code", lang: fence.lang, text: fence.lines.join("\n") })
    return items
  }

  static nameOf(title) {
    const match = title.match(/^`([^`\n]+)`/)
    if (!match) return null
    return match[1].replace(/\(.*$/s, "").trim()
  }

  static parse(markdown) {
    const sections = []
    let current = { title: null, name: null, items: [] }
    for (const item of DocsSections.items(markdown)) {
      if (item.kind === "heading" && item.level <= 2) {
        sections.push(current)
        current = {
          title: item.level === 2 ? item.text : null,
          name: item.level === 2 ? DocsSections.nameOf(item.text) : null,
          items: [],
        }
        continue
      }
      current.items.push(item)
    }
    sections.push(current)
    return sections.filter((section) => section.title !== null)
  }

  static declarationAt(section, languages = DocsSections.LANGUAGES) {
    return section.items.findIndex((item) => item.kind === "code" && languages.has(item.lang))
  }

  static codeBlocks(section, languages = DocsSections.LANGUAGES) {
    return section.items.filter((item) => item.kind === "code" && languages.has(item.lang))
  }

  static hasProse(section, until = DocsSections.declarationAt(section)) {
    const end = until === -1 ? section.items.length : until
    return section.items
      .slice(0, end)
      .some((item) => item.kind === "line" && item.text.trim() !== "")
  }

  static after(section, from = DocsSections.declarationAt(section)) {
    return section.items
      .slice(from + 1)
      .filter((item) => item.kind !== "code")
      .map((item) =>
        item.kind === "heading" ? `${"#".repeat(item.level)} ${item.text}` : item.text,
      )
  }

  static spans(text) {
    return [...text.matchAll(DocsSections.SPAN)].map((match) => match[1].trim())
  }

  static escape(name) {
    return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  }

  static describes(lines, name) {
    const pattern = new RegExp(`^(?:\\.\\.\\.)?${DocsSections.escape(name)}(?=$|[?(:=\\s<])`)
    return lines.some((line) => DocsSections.spans(line).some((span) => pattern.test(span)))
  }

  static starts(line, owner) {
    const head = line.match(/^#{3,6}\s+(.*)$/) ?? line.match(DocsSections.TOP_ITEM)
    if (!head) return null
    const span = head[1].match(/^`([^`\n]+)`/)
    if (!span) return null
    const text = span[1].trim().replace(/^static\s+/, "")
    const prefix = new RegExp(
      `^(?:new\\s+${DocsSections.escape(owner)}(?=\\()|${DocsSections.escape(owner)}\\.)`,
    )
    if (/^new\s/.test(text) && prefix.test(text)) return "constructor"
    const bare = text.replace(prefix, "")
    const name = bare.match(/^[A-Za-z_$][\w$]*/)
    return name ? name[0] : null
  }

  static regions(lines, owner, members) {
    const known = new Set(members)
    const regions = new Map()
    let open = null
    for (const line of lines) {
      const started = DocsSections.starts(line, owner)
      if (started !== null && known.has(started)) {
        open = started
        if (!regions.has(open)) regions.set(open, [])
        continue
      }
      if (/^#{3,6}\s/.test(line)) open = null
      if (open) regions.get(open).push(line)
    }
    return regions
  }

  static constants(sections) {
    return sections.filter((section) => section.title === DocsSections.CONSTANTS)
  }

  static declared(code) {
    return code
      .split("\n")
      .map((line) => line.match(DocsSections.DECLARED))
      .filter(Boolean)
      .map((match) => match[1])
  }

  static constantNames(markdown, languages = DocsSections.LANGUAGES) {
    return new Set(
      DocsSections.constants(DocsSections.parse(markdown)).flatMap((section) =>
        DocsSections.codeBlocks(section, languages).flatMap((block) =>
          DocsSections.declared(block.text),
        ),
      ),
    )
  }
}
