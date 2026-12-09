import { relative, resolve } from "node:path"
import { DocsConfig } from "../docs-config.mjs"
import { SiteBuild } from "./site-build.mjs"

export class SiteCli {
  static NAME = "house-docs"
  static USAGE =
    "usage: house-docs build [--out <dir>] [--source-base <url>] [--root <dir>] [--config <file>]"
  static VALUES = new Map([
    ["--out", "out"],
    ["--source-base", "sourceBase"],
    ["--root", "root"],
    ["--config", "config"],
  ])

  static parse(argv) {
    const options = { out: null, sourceBase: null, root: null, config: null }
    for (let i = 0; i < argv.length; i += 1) {
      const flag = argv[i]
      const value = argv[i + 1]
      if (!SiteCli.VALUES.has(flag) || value === undefined || value.startsWith("--")) {
        throw new Error(SiteCli.USAGE)
      }
      options[SiteCli.VALUES.get(flag)] = value
      i += 1
    }
    return options
  }

  static findings(findings, log) {
    if (!findings.length) {
      log("docs: the check reports nothing")
      return
    }
    const counts = new Map()
    for (const finding of findings) counts.set(finding.rule, (counts.get(finding.rule) ?? 0) + 1)
    const byRule = [...counts.entries()].map(([rule, count]) => `${rule} ${count}`).join(", ")
    log(
      `docs: the check reports ${findings.length} finding(s) before its baseline (${byRule}); ` +
        "the report page lists them and `house-docs check` decides",
    )
  }

  static summary(totals) {
    const packages = totals.packages === undefined ? "" : `${totals.packages} packages, `
    return (
      `docs: ${packages}${totals.pages} pages, ` +
      `${totals.documented}/${totals.sources} sources documented, ` +
      `${totals.stale} stale heading(s), ${totals.missing} removed path(s) cited`
    )
  }

  static async run(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
    let options
    try {
      options = SiteCli.parse(argv)
    } catch (failure) {
      error(failure.message)
      return 2
    }
    const root = resolve(cwd, options.root ?? ".")
    try {
      const config = await DocsConfig.load(root, options.config)
      const { out, totals, findings } = await SiteBuild.build({
        root,
        config,
        out: options.out,
        sourceBase: options.sourceBase,
      })
      SiteCli.findings(findings, log)
      log(SiteCli.summary(totals))
      log(`docs: open ${relative(root, out) || "."}/index.html`)
      return 0
    } catch (failure) {
      error(failure instanceof Error ? failure.message : String(failure))
      return 1
    }
  }
}
