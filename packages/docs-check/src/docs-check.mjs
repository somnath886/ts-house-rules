import { readFileSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsExports } from "./docs-exports.mjs"
import { DocsFormat } from "./docs-format.mjs"
import { DocsScope } from "./docs-scope.mjs"
import { DocsTree } from "./docs-tree.mjs"

export class DocsCheck {
  static TREE_RULES = ["nodoc", "orphan", "dup"]
  static DOC_RULES = ["stale", "undoc", ...DocsFormat.RULES]
  static RULES = [...DocsCheck.TREE_RULES, "parse", ...DocsCheck.DOC_RULES]
  static BARREL_RULES = ["stale"]

  static run(root, config, parser = DocsExports.parser()) {
    const tree = DocsTree.collect(root, config)
    const findings = DocsCheck.tree(tree, config)
    const languages = new Set(config.languages)
    for (const entry of tree.docs) {
      const markdown = readFileSync(join(root, entry.doc), "utf8")
      const code = readFileSync(join(root, entry.source), "utf8")
      findings.push(
        ...DocsCheck.doc({
          ...entry,
          markdown,
          code,
          parser,
          languages,
          barrels: config.barrels,
          barrelRules: config.barrelRules,
        }),
      )
    }
    return findings
  }

  static tree(tree, config) {
    const findings = []
    for (const source of tree.undocumented) {
      findings.push({
        rule: "nodoc",
        doc: `${DocsScope.stem(source, config)}.md`,
        name: posix.basename(source),
        message: "the source has no sibling doc",
      })
    }
    for (const doc of tree.orphans) {
      findings.push({
        rule: "orphan",
        doc,
        name: posix.basename(doc),
        message: "no source shares its name",
      })
    }
    for (const group of tree.duplicates) {
      findings.push({
        rule: "dup",
        doc: `${DocsScope.stem(group[0], config)}.md`,
        name: group.map((source) => posix.basename(source)).join(","),
        message: "sources share one base name and one doc; keep one per directory",
      })
    }
    return findings
  }

  static doc({
    doc,
    source,
    markdown,
    code,
    parser,
    languages,
    barrels,
    barrelRules = DocsCheck.BARREL_RULES,
  }) {
    let program
    try {
      program = DocsExports.parse(code, source, parser)
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : String(failure)
      return [{ rule: "parse", doc, name: posix.basename(source), message }]
    }
    const findings = []
    for (const heading of DocsExports.stale(markdown, program)) {
      findings.push({
        rule: "stale",
        doc,
        name: heading.replace(/\(.*$/s, "").trim(),
        message: "the heading names nothing the source exports",
      })
    }
    for (const name of DocsExports.uncovered(markdown, program, languages)) {
      findings.push({
        rule: "undoc",
        doc,
        name,
        message: name.includes(".")
          ? "public method never named in a backtick span"
          : "export has no section and is not in the `## Constants` block",
      })
    }
    const barrel = DocsFormat.isBarrel(source, barrels)
    findings.push(
      ...DocsFormat.check({ doc, source, markdown, program, parser, languages, barrels: [] }),
    )
    return barrel ? findings.filter((finding) => barrelRules.includes(finding.rule)) : findings
  }
}
