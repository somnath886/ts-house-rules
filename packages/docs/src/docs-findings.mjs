import { readFileSync } from "node:fs"
import { join, posix } from "node:path"
import { DocsExports } from "./docs-exports.mjs"
import { DocsFormat } from "./docs-format.mjs"
import { DocsProfile } from "./docs-profile.mjs"
import { DocsScope } from "./docs-scope.mjs"
import { DocsTree } from "./docs-tree.mjs"
import { NextPageExtensions } from "./next-page-extensions.mjs"

export class DocsFindings {
  static TREE_RULES = ["nodoc", "orphan", "dup"]
  static DOC_RULES = ["stale", "undoc", ...DocsFormat.RULES]
  static RULES = [...DocsFindings.TREE_RULES, "parse", ...DocsFindings.DOC_RULES]
  static BARREL_RULES = ["stale"]

  static run(root, config, parser = DocsExports.parser(), tree = DocsTree.collect(root, config)) {
    const findings = DocsFindings.tree(tree, config)
    if (config.next?.pageExtensions) {
      findings.push(...NextPageExtensions.problems(root, tree.files, config.routes))
    }
    const languages = new Set(config.languages)
    for (const entry of tree.docs) {
      const markdown = readFileSync(join(root, entry.doc), "utf8")
      const code = readFileSync(join(root, entry.source), "utf8")
      findings.push(
        ...DocsFindings.doc({
          ...entry,
          markdown,
          code,
          parser,
          languages,
          barrels: config.barrels,
          barrelRules: config.barrelRules,
          format: config.format,
        }),
      )
    }
    return findings
  }

  static tree(tree, config) {
    const findings = []
    const rules = new Set(DocsProfile.treeRules(config.format))
    const nodoc = (source, message) =>
      findings.push({
        rule: "nodoc",
        doc: `${DocsScope.stem(source, config)}.md`,
        name: posix.basename(source),
        message,
      })
    for (const source of tree.undocumented) nodoc(source, "the source has no sibling doc")
    if (DocsProfile.shadowedNeedDoc(config.format)) {
      for (const source of tree.shadowed ?? []) {
        nodoc(source, "another source with its base name already pairs with the doc")
      }
    }
    for (const doc of DocsFindings.orphans(tree, config, rules)) {
      findings.push({
        rule: "orphan",
        doc,
        name: posix.basename(doc),
        message: "no source shares its name",
      })
    }
    for (const group of rules.has("dup") ? tree.duplicates : []) {
      findings.push({
        rule: "dup",
        doc: `${DocsScope.stem(group[0], config)}.md`,
        name: group.map((source) => posix.basename(source)).join(","),
        message: "sources share one base name and one doc; keep one per directory",
      })
    }
    return findings
  }

  static orphans(tree, config, rules = new Set(DocsProfile.treeRules(config.format))) {
    if (rules.has("orphan")) return tree.orphans
    const dirs = config.orphanDirs ?? []
    return tree.orphans.filter((doc) => dirs.some((dir) => DocsScope.within(doc, dir)))
  }

  static doc({
    doc,
    source,
    markdown,
    code,
    parser,
    languages,
    barrels,
    barrelRules = DocsFindings.BARREL_RULES,
    format = DocsProfile.HOUSE,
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
    const constantsBlock = DocsProfile.constantsBlock(format)
    for (const name of DocsExports.uncovered(markdown, program, languages, constantsBlock)) {
      findings.push({
        rule: "undoc",
        doc,
        name,
        message: name.includes(".")
          ? "public method never named in a backtick span"
          : constantsBlock
            ? "export has no section and is not in the `## Constants` block"
            : "export has no section",
      })
    }
    const barrel = DocsFormat.isBarrel(source, barrels)
    if (DocsProfile.formatRules(format)) {
      findings.push(
        ...DocsFormat.check({ doc, source, markdown, program, parser, languages, barrels: [] }),
      )
    }
    return barrel ? findings.filter((finding) => barrelRules.includes(finding.rule)) : findings
  }
}
