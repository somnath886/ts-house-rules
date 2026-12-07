import path from "node:path"
import { HouseBaseline } from "./baseline.mjs"
import { HouseConfigLoader } from "./config-loader.mjs"
import { HouseParser } from "./parser.mjs"
import { HousePresets } from "./presets.mjs"
import { HouseRepoCheck } from "./repo-check.mjs"
import { HouseSettings } from "./settings.mjs"

export class HouseRepoCheckCli {
  static USAGE = [
    "Usage: house-repo-check [--root <dir>] [--config <file>] [--baseline <file>]",
    "                        [--update-baseline] [--allow-grow]",
    "",
    "  --root <dir>        repository root (default: the current directory)",
    "  --config <file>     house config (default: house.config.mjs, then package.json#house)",
    "  --baseline <file>   baseline JSON (default: the config's baseline, else house-baseline.json)",
    "  --update-baseline   remove fixed violations from the baseline (never adds)",
    "  --allow-grow        with --update-baseline, also add new violations",
  ].join("\n")

  static FLAGS = new Set(["--update-baseline", "--allow-grow", "--help", "-h"])

  static VALUES = new Set(["--root", "--config", "--baseline"])

  static parseArgs(argv) {
    const args = {
      root: ".",
      config: null,
      baseline: null,
      update: false,
      grow: false,
      help: false,
    }
    for (let index = 0; index < argv.length; index += 1) {
      const arg = argv[index]
      if (HouseRepoCheckCli.VALUES.has(arg)) {
        const value = argv[index + 1]
        if (value === undefined || value.startsWith("--")) {
          throw new Error(`${arg} needs a value`)
        }
        args[arg.slice(2)] = value
        index += 1
      } else if (arg === "--update-baseline") {
        args.update = true
      } else if (arg === "--allow-grow") {
        args.grow = true
      } else if (arg === "--help" || arg === "-h") {
        args.help = true
      } else {
        throw new Error(`unknown argument: ${arg}`)
      }
    }
    if (args.grow && !args.update) throw new Error("--allow-grow needs --update-baseline")
    return args
  }

  static async check(args, cwd) {
    const root = path.resolve(cwd, args.root)
    const { config } = await HouseConfigLoader.load(root, args.config)
    const settings = HouseSettings.resolve({
      layers: HousePresets.layersFor(config.presets ?? []),
      config,
    })
    const parse = await HouseParser.create()
    const files = HouseRepoCheck.files(root, settings)
    const actual = HouseRepoCheck.violations(root, files, parse, settings)
    const baselineFile = path.resolve(root, args.baseline ?? config.baseline ?? HouseBaseline.FILE)
    return { root, files, actual, baselineFile }
  }

  static report(lines, label, values) {
    if (values.length === 0) return
    lines.push(`${label}:`)
    for (const value of values) lines.push(`  ${value}`)
  }

  static async main(argv, io = { out: console.log, err: console.error, cwd: process.cwd() }) {
    let args
    try {
      args = HouseRepoCheckCli.parseArgs(argv)
    } catch (error) {
      io.err(`house-repo-check: ${error.message}\n\n${HouseRepoCheckCli.USAGE}`)
      return 2
    }
    if (args.help) {
      io.out(HouseRepoCheckCli.USAGE)
      return 0
    }
    let result
    let baseline
    try {
      result = await HouseRepoCheckCli.check(args, io.cwd)
      baseline = HouseBaseline.read(result.baselineFile)
    } catch (error) {
      io.err(`house-repo-check: ${error.message}`)
      return 2
    }
    const { added, fixed } = HouseBaseline.compare(result.actual, baseline)
    const name = path.relative(result.root, result.baselineFile) || result.baselineFile
    const lines = []
    if (args.update) {
      const next = HouseBaseline.next(result.actual, baseline, args.grow)
      HouseBaseline.write(result.baselineFile, next)
      lines.push(`house-repo-check: wrote ${next.length} entries to ${name}`)
      if (!args.grow) HouseRepoCheckCli.report(lines, "New violations (not added)", added)
      io.out(lines.join("\n"))
      return args.grow || added.length === 0 ? 0 : 1
    }
    if (added.length === 0 && fixed.length === 0) {
      io.out(
        `house-repo-check: ${result.files.length} files, no new violations (${baseline.length} in ${name})`,
      )
      return 0
    }
    HouseRepoCheckCli.report(lines, "New violations (fix them)", added)
    HouseRepoCheckCli.report(
      lines,
      `Fixed violations (run with --update-baseline to remove them from ${name})`,
      fixed,
    )
    io.err(lines.join("\n"))
    return 1
  }
}
