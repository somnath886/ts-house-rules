import { realpathSync } from "node:fs"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { DocsBaseline } from "./docs-baseline.mjs"
import { DocsFindings } from "./docs-findings.mjs"
import { DocsConfig } from "./docs-config.mjs"
import { DocsFormat } from "./docs-format.mjs"
import { NextPageExtensions } from "./next-page-extensions.mjs"

export class DocsCli {
  static NAME = "house-docs"
  static USAGE =
    "usage: house-docs check [--all] [--update-baseline [--allow-grow]] [--root <dir>] " +
    "[--config <file>]"
  static VALUES = new Map([
    ["--root", "root"],
    ["--config", "config"],
  ])
  static SWITCHES = new Map([
    ["--all", "all"],
    ["--update-baseline", "updateBaseline"],
    ["--allow-grow", "allowGrow"],
    ["--help", "help"],
    ["-h", "help"],
  ])

  static parse(argv) {
    const options = {
      all: false,
      updateBaseline: false,
      allowGrow: false,
      help: false,
      root: null,
      config: null,
    }
    for (let i = 0; i < argv.length; i += 1) {
      const flag = argv[i]
      if (DocsCli.SWITCHES.has(flag)) {
        options[DocsCli.SWITCHES.get(flag)] = true
        continue
      }
      const value = argv[i + 1]
      if (!DocsCli.VALUES.has(flag) || value === undefined || value.startsWith("-")) {
        throw new Error(DocsCli.USAGE)
      }
      options[DocsCli.VALUES.get(flag)] = value
      i += 1
    }
    if (options.allowGrow && !options.updateBaseline) throw new Error(DocsCli.USAGE)
    return options
  }

  static check(root, config, options, log) {
    const all = DocsFindings.run(root, config)
    const ratchet = new Set(config.baselineRules)
    const strict = all.filter((finding) => !ratchet.has(finding.rule))
    const findings = all.filter((finding) => ratchet.has(finding.rule))
    for (const finding of strict) log(DocsFormat.line(finding))
    const file = resolve(root, config.baseline)
    const shown = relative(root, file) || config.baseline
    const counts = DocsBaseline.counts(findings)
    if (options.updateBaseline) {
      const { written, over } = DocsBaseline.update(file, counts, { allowGrow: options.allowGrow })
      if (!written) {
        for (const { doc, rule, count, allowed } of over) {
          log(`grow   ${doc}: ${rule} ${count}, baseline allows ${allowed}`)
        }
        log(
          `${DocsCli.NAME}: baseline not updated; ${over.length} count(s) would grow, fix those ` +
            "docs (growing the baseline needs sign-off and --allow-grow)",
        )
        return 1
      }
      if (over.length) log(`${DocsCli.NAME}: --allow-grow raised ${over.length} count(s)`)
      log(`${DocsCli.NAME}: wrote ${shown}`)
    }
    const baseline = DocsBaseline.read(file)
    const compared = DocsBaseline.compare(baseline, counts)
    for (const line of DocsBaseline.lines({ findings, ...compared, all: options.all })) log(line)
    for (const line of DocsBaseline.summary(findings, baseline, compared)) log(line)
    const guard = NextPageExtensions.status(root, config.next ?? { pageExtensions: false })
    if (guard) log(`  ${guard}`)
    const count = strict.length + compared.over.length + compared.fixed.length
    log(count ? `${DocsCli.NAME}: ${count} problem(s)` : `${DocsCli.NAME}: ok`)
    return count ? 1 : 0
  }

  static async run(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
    let options
    try {
      options = DocsCli.parse(argv)
    } catch (failure) {
      error(failure.message)
      return 2
    }
    if (options.help) {
      log(DocsCli.USAGE)
      return 0
    }
    const root = resolve(cwd, options.root ?? ".")
    try {
      const config = await DocsConfig.load(root, options.config)
      return DocsCli.check(root, config, options, log)
    } catch (failure) {
      error(failure instanceof Error ? failure.message : String(failure))
      return 1
    }
  }

  static isMain(url, entry) {
    if (!entry) return false
    try {
      return realpathSync(fileURLToPath(url)) === realpathSync(entry)
    } catch {
      return false
    }
  }
}
