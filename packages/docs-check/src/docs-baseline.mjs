import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { DocsFormat } from "./docs-format.mjs"
import { DocsTree } from "./docs-tree.mjs"

export class DocsBaseline {
  static UPDATE = "house-docs-check --update-baseline"

  static read(file) {
    if (!existsSync(file)) return {}
    const parsed = JSON.parse(readFileSync(file, "utf8"))
    const valid =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Object.values(parsed).every(
        (rules) =>
          rules &&
          typeof rules === "object" &&
          !Array.isArray(rules) &&
          Object.values(rules).every((count) => Number.isInteger(count) && count >= 0),
      )
    if (!valid) {
      throw new Error(`${file} must be an object of doc path to rule counts`)
    }
    return parsed
  }

  static sorted(record) {
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, record[key]]),
    )
  }

  static counts(findings) {
    const counts = {}
    for (const { doc, rule } of findings) {
      counts[doc] ??= {}
      counts[doc][rule] = (counts[doc][rule] ?? 0) + 1
    }
    return Object.fromEntries(
      Object.entries(DocsBaseline.sorted(counts)).map(([doc, rules]) => [
        doc,
        DocsBaseline.sorted(rules),
      ]),
    )
  }

  static pairs(record) {
    return Object.entries(record).flatMap(([doc, rules]) =>
      Object.entries(rules).map(([rule, count]) => ({ doc, rule, count })),
    )
  }

  static compare(baseline, counts) {
    const over = DocsBaseline.pairs(counts)
      .map((pair) => ({ ...pair, allowed: baseline[pair.doc]?.[pair.rule] ?? 0 }))
      .filter((pair) => pair.count > pair.allowed)
    const fixed = DocsBaseline.pairs(baseline)
      .map(({ doc, rule, count }) => ({
        doc,
        rule,
        allowed: count,
        count: counts[doc]?.[rule] ?? 0,
      }))
      .filter((pair) => pair.count < pair.allowed)
    return { over, fixed }
  }

  static serialize(counts) {
    return `${JSON.stringify(counts, null, 2)}\n`
  }

  static update(file, counts, { allowGrow = false } = {}) {
    const { over } = DocsBaseline.compare(DocsBaseline.read(file), counts)
    if (over.length && !allowGrow) return { written: false, over }
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, DocsBaseline.serialize(counts))
    return { written: true, over }
  }

  static newFindings(findings, over) {
    const keys = new Set(over.map(({ doc, rule }) => `${doc}\0${rule}`))
    return findings.filter(({ doc, rule }) => keys.has(`${doc}\0${rule}`))
  }

  static lines({ findings, over, fixed, all = false }) {
    const lines = (all ? findings : DocsBaseline.newFindings(findings, over)).map((finding) =>
      DocsFormat.line(finding),
    )
    for (const { doc, rule, count, allowed } of over) {
      if (allowed) lines.push(`worse  ${doc}: ${rule} ${count}, baseline allows ${allowed}`)
    }
    for (const { doc, rule, count, allowed } of fixed) {
      lines.push(
        `fixed  ${doc}: ${rule} ${count}, baseline still allows ${allowed}; run ${DocsBaseline.UPDATE}`,
      )
    }
    return lines
  }

  static tally(keys) {
    const counts = new Map()
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
    return [...counts.entries()].sort(([a], [b]) => DocsTree.order(a, b))
  }

  static summary(findings, baseline, { over, fixed }) {
    const docs = Object.keys(baseline)
    if (!findings.length && !docs.length) return []
    const rules = DocsBaseline.tally(findings.map((finding) => finding.rule))
      .map(([rule, count]) => `${rule} ${count}`)
      .join(", ")
    const areas = DocsBaseline.tally(docs.map((doc) => DocsTree.area(doc)))
      .map(([area, count]) => `${area} ${count}`)
      .join(", ")
    const touched = new Set(findings.map((finding) => finding.doc)).size
    return [
      `house-docs-check: ${findings.length} finding(s) in ${touched} doc(s); ` +
        `${over.length} new or worse, ${fixed.length} fixed but still baselined`,
      `  by rule: ${rules || "none"}`,
      `  baselined docs: ${docs.length}${areas ? ` (${areas})` : ""}`,
    ]
  }
}
