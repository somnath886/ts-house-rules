import fs from "node:fs"

export class HouseSuppressions {
  static TS_DIRECTIVE = "@ts-expect-error"

  static section(markdown) {
    if (typeof markdown !== "string") return null
    const lines = markdown.split(/\r?\n/)
    const start = lines.findIndex((line) => /^##\s+Suppressions\s*$/.test(line))
    if (start < 0) return null
    const rest = lines.slice(start + 1)
    const end = rest.findIndex((line) => /^#{1,2}\s/.test(line))
    return (end < 0 ? rest : rest.slice(0, end)).join("\n")
  }

  static directive(body) {
    const text = body.trim()
    const ts = HouseSuppressions.TS_DIRECTIVE
    if (text === ts || text.startsWith(`${ts} `)) return { kind: "ts", names: [ts] }
    const match = /^eslint-disable-next-line\s+(.+)$/s.exec(text)
    if (!match) return null
    const names = match[1]
      .split(/\s--\s/)[0]
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
    if (names.length === 0 || names.some((name) => /\s/.test(name))) return null
    return { kind: "eslint", names }
  }

  static disables(body) {
    const match = /^eslint-disable(-next-line|-line)?(?:\s+(.*))?$/s.exec(body.trim())
    if (!match) return null
    const names = ` ${match[2] ?? ""} `
      .split(/\s--\s/)[0]
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
    return { nextLine: match[1] === "-next-line", names }
  }

  static entries(section) {
    if (typeof section !== "string") return []
    const names = []
    let fenced = false
    for (const line of section.split(/\r?\n/)) {
      if (/^\s*(?:```|~~~)/.test(line)) {
        fenced = !fenced
        continue
      }
      if (fenced) continue
      const match = /^\s*(?:[-*+]|\d+[.)])\s+`([^`\n]+)`/.exec(line)
      if (match) names.push(match[1].trim())
    }
    return names
  }

  static prefixes(prefix) {
    if (typeof prefix === "string") return [prefix]
    if (!Array.isArray(prefix)) return []
    return prefix.filter((entry) => typeof entry === "string")
  }

  static prefixOf(name, prefix) {
    const matches = HouseSuppressions.prefixes(prefix).filter((entry) => name.startsWith(entry))
    if (matches.length === 0) return null
    return matches.reduce((longest, entry) => (entry.length > longest.length ? entry : longest))
  }

  static covered(name, prefix) {
    return HouseSuppressions.prefixOf(name, prefix) !== null
  }

  static locked(name, prefix, suppressible = []) {
    return HouseSuppressions.covered(name, prefix) && !suppressible.includes(name)
  }

  static allows(body, markdown, prefix, suppressible = []) {
    const directive = HouseSuppressions.directive(body)
    if (!directive) return false
    if (directive.names.some((name) => HouseSuppressions.locked(name, prefix, suppressible))) {
      return false
    }
    const entries = HouseSuppressions.entries(HouseSuppressions.section(markdown))
    return directive.names.every((name) => entries.includes(name))
  }

  static readDoc(docPath) {
    try {
      return fs.readFileSync(docPath, "utf8")
    } catch {
      return null
    }
  }
}
