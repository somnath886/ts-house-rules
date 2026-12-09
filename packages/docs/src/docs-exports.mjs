import tseslint from "typescript-eslint"
import { DocsSections } from "./docs-sections.mjs"
import { ModuleExports } from "./module-exports.mjs"

export class DocsExports {
  static HEADING = /^## `([^`\n]+)`/gm
  static JSX = /\.(?:tsx|jsx?)$/

  static parser() {
    return tseslint.parser
  }

  static parse(code, filePath, parser = DocsExports.parser()) {
    return parser.parseForESLint(code, {
      sourceType: "module",
      ecmaVersion: "latest",
      range: true,
      loc: true,
      filePath,
      jsx: DocsExports.JSX.test(filePath),
    }).ast
  }

  static hasHeading(markdown, name) {
    return markdown.split(/\r?\n/).some((line) => line.startsWith(`## \`${name}\``))
  }

  static mentions(markdown, name) {
    const spans = markdown.match(/`[^`\n]+`/g) ?? []
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const pattern = new RegExp(`(?<![\\w$])${escaped}(?![\\w$])`)
    return spans.some((span) => pattern.test(span))
  }

  static headings(markdown) {
    return [...markdown.matchAll(DocsExports.HEADING)].map((match) => match[1])
  }

  static names(program) {
    const entries = ModuleExports.of(program)
    const members = new Map(
      ModuleExports.classes(program).map(({ name, node }) => [
        name,
        new Set(node.body.body.map((member) => ModuleExports.memberName(member)).filter(Boolean)),
      ]),
    )
    return {
      exports: new Set(entries.map((entry) => entry.name).filter(Boolean)),
      members,
      open: entries.some((entry) => entry.name === null),
    }
  }

  static known(heading, names) {
    const name = heading.replace(/\(.*$/s, "").trim()
    const dot = name.indexOf(".")
    if (dot === -1) return names.exports.has(name)
    const owner = name.slice(0, dot)
    const member = name.slice(dot + 1)
    if (names.members.has(owner)) return names.members.get(owner).has(member)
    return names.exports.has(owner)
  }

  static stale(markdown, program) {
    const names = DocsExports.names(program)
    if (names.open) return []
    return DocsExports.headings(markdown).filter((heading) => !DocsExports.known(heading, names))
  }

  static uncovered(markdown, program, languages = DocsSections.LANGUAGES, constantsBlock = true) {
    const missing = []
    const constants = constantsBlock ? DocsSections.constantNames(markdown, languages) : new Set()
    for (const entry of ModuleExports.of(program)) {
      if (
        entry.name !== null &&
        !constants.has(entry.name) &&
        !DocsExports.hasHeading(markdown, entry.name)
      ) {
        missing.push(entry.name)
      }
    }
    for (const { name, node } of ModuleExports.classes(program)) {
      for (const method of ModuleExports.publicMethods(node)) {
        if (!DocsExports.mentions(markdown, method)) missing.push(`${name}.${method}`)
      }
    }
    return missing
  }
}
