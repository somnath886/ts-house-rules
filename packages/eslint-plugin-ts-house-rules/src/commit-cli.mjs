import path from "node:path"
import { HouseCommitCheck } from "./commit-check.mjs"
import { HouseConfigLoader } from "./config-loader.mjs"

export class HouseCommitCheckCli {
  static USAGE = [
    "Usage: house-commit-check [--all] [--config <file>]",
    "",
    "Refuses staged files that look like secrets or match commitHygiene.blocked.",
    "Run it from a git pre-commit hook, and with --all in CI.",
    "",
    "  --all             check every tracked file, not only what is staged",
    "  --config <file>   house config (default: house.config.mjs at the repository root,",
    "                    then package.json#house)",
  ].join("\n")

  static parseArgs(argv) {
    const args = { all: false, config: null, help: false }
    for (let index = 0; index < argv.length; index += 1) {
      const arg = argv[index]
      if (arg === "--all") args.all = true
      else if (arg === "--help" || arg === "-h") args.help = true
      else if (arg === "--config") {
        index += 1
        const value = argv[index]
        if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value`)
        args.config = value
      } else throw new Error(`unknown argument: ${arg}`)
    }
    return args
  }

  static async check(args, cwd) {
    const top = HouseCommitCheck.top(cwd)
    const explicit = args.config === null ? null : path.resolve(cwd, args.config)
    const { config } = await HouseConfigLoader.load(top, explicit)
    const settings = HouseCommitCheck.settings(config.commitHygiene)
    const files = HouseCommitCheck.files(top, args.all)
    const read = (file) => HouseCommitCheck.staged(top, file)
    return { files, found: HouseCommitCheck.findings(files, settings, read) }
  }

  static printable(text) {
    return /\p{Cc}/u.test(text) ? JSON.stringify(text) : text
  }

  static report(found, all) {
    return [
      all
        ? "house-commit-check: tracked files that should not be in the repository:"
        : "house-commit-check: commit refused. These staged files should not be committed:",
      ...found.map(({ file, reason }) => `  ${HouseCommitCheckCli.printable(file)} (${reason})`),
      "",
      all
        ? "Remove each one with: git rm --cached <path>. A real secret is already in the history: replace it."
        : "Unstage each one with: git restore --staged <path> (git rm --cached <path> before the first commit).",
      "Add it to .gitignore if it must never be committed.",
      "If a match is wrong, list the path in commitHygiene.allowed in the house config. An agent asks",
      "the user before it does that, and does not get past this check with --no-verify.",
    ].join("\n")
  }

  static async main(argv, io = { out: console.log, err: console.error, cwd: process.cwd() }) {
    let args
    try {
      args = HouseCommitCheckCli.parseArgs(argv)
    } catch (error) {
      io.err(`house-commit-check: ${error.message}\n\n${HouseCommitCheckCli.USAGE}`)
      return 2
    }
    if (args.help) {
      io.out(HouseCommitCheckCli.USAGE)
      return 0
    }
    try {
      const { files, found } = await HouseCommitCheckCli.check(args, io.cwd)
      if (found.length > 0) {
        io.err(HouseCommitCheckCli.report(found, args.all))
        return 1
      }
      io.out(`house-commit-check: ${files.length} files, nothing to refuse`)
      return 0
    } catch (error) {
      io.err(`house-commit-check: could not check the files, so this fails: ${error.message}`)
      return 2
    }
  }
}
