import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { homedir, tmpdir } from "node:os"
import { dirname, join, parse, resolve } from "node:path"
import { createInterface } from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { InstallGitignore } from "./install-gitignore.mjs"
import { InstallKits } from "./install-kits.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallPlan } from "./install-plan.mjs"
import { InstallPrompt } from "./install-prompt.mjs"
import { InstallSettings } from "./install-settings.mjs"
import { InstallStacks } from "./install-stacks.mjs"
import { InstallToolIgnores } from "./install-tool-ignores.mjs"

export class InstallCli {
  static NAME = "ts-house-rules"

  static USAGE =
    "usage: ts-house-rules [install] [--stacks <list>] [--overwrite | --keep] [--hook | --no-hook] [--dry-run] " +
    "[--with <kits>] [--kits-dir <dir>] [--dir <project>] [--source <plugin dir>]"

  static SOURCE = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../plugins/ts-house-rules",
  )

  static KITS_SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), "../../kits/src")

  static VALUES = new Map([
    ["--stacks", "stacks"],
    ["--dir", "dir"],
    ["--source", "source"],
    ["--with", "with"],
    ["--kits-dir", "kitsDir"],
    ["--kits-source", "kitsSource"],
  ])

  static SWITCHES = new Map([
    ["--overwrite", "overwrite"],
    ["--keep", "keep"],
    ["--dry-run", "dryRun"],
    ["--hook", "hookOn"],
    ["--no-hook", "hookOff"],
    ["--help", "help"],
    ["-h", "help"],
  ])

  static LABELS = {
    create: "new",
    update: "update",
    conflict: "conflict",
    kept: "kept (yours)",
    remove: "remove",
    orphan: "left (yours, no longer shipped)",
    blocked: "refused (symlink)",
  }

  static parse(argv) {
    const options = {
      overwrite: false,
      keep: false,
      dryRun: false,
      hookOn: false,
      hookOff: false,
      help: false,
      stacks: null,
      dir: null,
      source: null,
      with: null,
      kitsDir: null,
      kitsSource: null,
    }
    const args = argv[0] === "install" ? argv.slice(1) : argv
    for (let i = 0; i < args.length; i += 1) {
      const flag = args[i]
      if (InstallCli.SWITCHES.has(flag)) {
        options[InstallCli.SWITCHES.get(flag)] = true
        continue
      }
      const value = args[i + 1]
      if (!InstallCli.VALUES.has(flag) || value === undefined || value.startsWith("-")) {
        throw new Error(InstallCli.USAGE)
      }
      options[InstallCli.VALUES.get(flag)] = value
      i += 1
    }
    if (options.overwrite && options.keep) throw new Error(InstallCli.USAGE)
    if (options.hookOn && options.hookOff) throw new Error(InstallCli.USAGE)
    return options
  }

  static version(source) {
    const file = join(source, ".claude-plugin", "plugin.json")
    return JSON.parse(readFileSync(file, "utf8")).version
  }

  static diff(claudeDir, entry, log) {
    const dir = mkdtempSync(join(tmpdir(), "ts-house-rules-"))
    const incoming = join(dir, entry.path.split("/").join("__"))
    writeFileSync(incoming, entry.text)
    try {
      const current = join(entry.base ?? claudeDir, entry.path)
      execFileSync("git", ["diff", "--no-index", "--", current, incoming], {
        stdio: "inherit",
      })
    } catch (error) {
      if (error.status !== 1) log("  (git is needed to show a diff)")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  static async chooseStacks(options, manifest, root, io) {
    if (options.stacks !== null) return InstallStacks.parse(options.stacks)
    if (manifest.stacks !== null) return InstallStacks.ordered(manifest.stacks)
    const detected = InstallStacks.detect(root)
    if (io.ask === null) return detected
    return InstallPrompt.stacks(detected, { ask: io.ask, parse: InstallStacks.parse })
  }

  static settingsPlan(claudeDir, options, previous) {
    const file = join(claudeDir, InstallSettings.FILE)
    const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null)
    const text = read(file)
    const decision = InstallSettings.decide({
      flag: options.hookOff ? "off" : options.hookOn ? "on" : null,
      previous,
      registered: InstallSettings.registered(text),
      local: InstallSettings.registered(read(join(claudeDir, InstallSettings.LOCAL_FILE))),
    })
    const base = { file, want: decision.want, record: decision.record, note: decision.note }
    try {
      if (decision.want === "add") return { ...base, ...InstallSettings.merge(text), error: null }
      if (decision.want === "remove") {
        return { ...base, ...InstallSettings.remove(text), error: null }
      }
      return { ...base, text, changed: false, error: null }
    } catch (error) {
      return { ...base, text: null, changed: false, error: error.message, record: null }
    }
  }

  static report(entries, settings, log) {
    for (const entry of entries) {
      if (entry.action === "same") continue
      log(`  ${InstallCli.LABELS[entry.action].padEnd(14)} ${InstallCli.display(entry)}`)
    }
    if (settings.changed) {
      const label = settings.want === "remove" ? "hook removed" : "hook"
      log(`  ${label.padEnd(14)} .claude/${InstallSettings.FILE}`)
    }
    if (settings.note !== null && settings.note !== undefined) {
      log(`  ${"hook left out".padEnd(14)} ${settings.note}`)
    }
    if (settings.error !== null) {
      log(`  ${"not merged".padEnd(14)} .claude/${InstallSettings.FILE}: ${settings.error}`)
    }
  }

  static display(entry) {
    return entry.display ?? `.claude/${entry.path}`
  }

  static kitPlan(root, options, previous, sourceDir) {
    const kits =
      options.with !== null
        ? InstallKits.parse(options.with)
        : InstallKits.withRequired(previous.kits ?? [])
    const recorded = Object.keys(previous.kitFiles).length + Object.keys(previous.kitKept).length
    if (kits.length === 0 && recorded === 0) {
      return { kits, kitsDir: null, layout: null, entries: [], manifest: null, missing: [] }
    }
    if (kits.length > 0 && !existsSync(sourceDir)) {
      throw new Error(`the kits are missing from this copy of ts-house-rules (${sourceDir})`)
    }
    const kitsDir =
      options.kitsDir !== null
        ? InstallKits.normalizeDir(options.kitsDir)
        : (previous.kitsDir ?? "")
    const layout = InstallKits.layout(root, kitsDir)
    const allowed = existsSync(sourceDir) ? InstallKits.allowedPaths(sourceDir, layout) : new Set()
    const pick = (map) =>
      Object.fromEntries(Object.entries(map).filter(([path]) => allowed.has(path)))
    const manifest = { files: pick(previous.kitFiles), kept: pick(previous.kitKept) }
    const ignored = [...Object.keys(previous.kitFiles), ...Object.keys(previous.kitKept)].filter(
      (path) => !allowed.has(path),
    )
    const sources =
      kits.length > 0
        ? InstallKits.sources(sourceDir, kits, layout, {
            axios: InstallKits.usesAxios(root, layout),
          })
        : new Map()
    const kitOptions = {
      allowed: (path) => allowed.has(path),
      removes: false,
      normalize: (text) => InstallKits.normalize(text),
      backupUpdates: true,
    }
    const entries = InstallPlan.build(root, sources, manifest, kitOptions).map((entry) => ({
      ...entry,
      display: entry.path,
      base: root,
    }))
    return {
      kits,
      kitsDir: kits.length > 0 ? kitsDir : null,
      layout,
      entries,
      manifest,
      options: kitOptions,
      ignored,
      missing: InstallKits.missingDependencies(root, layout, kits),
    }
  }

  static reportKits(plan, log) {
    if (plan.layout === null) return
    for (const path of plan.ignored) {
      log(`  ${"ignored".padEnd(14)} kit file entry ${JSON.stringify(path)} (not a kit path here)`)
    }
    const names = plan.kits.length > 0 ? plan.kits.join(", ") : "none"
    log(`kits: ${names} (${plan.layout.kind} layout: ${plan.layout.shared}, ${plan.layout.client})`)
    for (const entry of plan.entries) {
      if (entry.action === "same") continue
      log(`  ${InstallCli.LABELS[entry.action].padEnd(14)} ${InstallCli.display(entry)}`)
    }
    if (plan.missing.length > 0) {
      log(`the kits import ${plan.missing.join(", ")}: add it to the project's dependencies`)
    }
  }

  static gitignored(root, entries) {
    const paths = entries
      .filter((entry) => !["remove", "orphan", "blocked"].includes(entry.action))
      .map((entry) => InstallCli.display(entry))
    paths.push(`.claude/${InstallSettings.FILE}`, `.claude/${InstallManifest.FILE}`)
    return InstallGitignore.check(root, paths) ?? []
  }

  static reportIgnored(ignored, log) {
    if (ignored.length === 0) return
    log("git ignores these files, so teammates and CI would not get them:")
    for (const entry of ignored) {
      log(
        `  ${"gitignored".padEnd(14)} ${entry.path} (${entry.source}:${entry.line}: ${entry.pattern})`,
      )
    }
    for (const line of InstallGitignore.advice(ignored)) log(line)
  }

  static applyKits(root, claudeDir, plan, choices, manifest) {
    manifest.kits = plan.kits.length > 0 ? plan.kits : null
    manifest.kitsDir = plan.kitsDir
    manifest.kitFiles = {}
    manifest.kitKept = {}
    const empty = { written: [], removed: [], skipped: [], orphaned: [], blocked: [], backedUp: [] }
    if (plan.layout === null) return empty
    const applied = InstallPlan.apply(
      root,
      plan.entries,
      choices,
      {},
      { ...plan.options, backupRoot: claudeDir, backupPrefix: "kits/" },
    )
    manifest.kitFiles = applied.manifest.files
    manifest.kitKept = applied.manifest.kept
    return applied.done
  }

  static reportTools(advice, log) {
    if (advice.length === 0) return
    log("ESLint or Prettier would check the installed hook and skills; add these ignores:")
    for (const line of advice) log(`  ${line}`)
  }

  static projectProblem(root) {
    const real = realpathSync(root)
    const hint = "run it in a project's root folder, or pass --dir <project>"
    let home = null
    try {
      home = realpathSync(homedir())
    } catch {
      home = null
    }
    if (real === home) {
      return `refusing to install into your home folder (its .claude holds your user settings); ${hint}`
    }
    if (real === parse(real).root) return `refusing to install into the filesystem root; ${hint}`
    if (!existsSync(join(root, "package.json")) && !existsSync(join(root, ".git"))) {
      return `${root} has no package.json and no .git, so it is not a project root; ${hint}`
    }
    return null
  }

  static async install(options, io) {
    const root = resolve(io.cwd, options.dir ?? ".")
    if (!existsSync(root)) throw new Error(`no such folder: ${root}`)
    const problem = InstallCli.projectProblem(root)
    if (problem !== null) throw new Error(problem)
    const source = options.source === null ? InstallCli.SOURCE : resolve(io.cwd, options.source)
    const claudeDir = join(root, ".claude")
    const previous = InstallManifest.read(claudeDir)
    const stacks = await InstallCli.chooseStacks(options, previous, root, io)
    const version = InstallCli.version(source)
    const entries = InstallPlan.build(claudeDir, InstallPlan.sources(source, stacks), previous)
    const kitsSource =
      options.kitsSource === null ? InstallCli.KITS_SOURCE : resolve(io.cwd, options.kitsSource)
    const kitPlan = InstallCli.kitPlan(root, options, previous, kitsSource)
    const settings = InstallCli.settingsPlan(claudeDir, options, previous)
    const fromVersion = previous.version === null ? "" : ` (installed: ${previous.version})`
    io.log(`ts-house-rules ${version} into ${claudeDir}${fromVersion}`)
    for (const path of previous.ignored) {
      io.log(`  ${"ignored".padEnd(14)} ${InstallManifest.FILE} entry ${JSON.stringify(path)}`)
    }
    io.log(`stacks: ${["core", "security", ...stacks].join(", ")}`)
    InstallCli.report(entries, settings, io.log)
    InstallCli.reportKits(kitPlan, io.log)
    const ignored = InstallCli.gitignored(root, [...entries, ...kitPlan.entries])
    InstallCli.reportIgnored(ignored, io.log)
    const tools = InstallToolIgnores.advice(root)
    InstallCli.reportTools(tools, io.log)
    if (options.dryRun) {
      io.log("dry run: nothing written")
      return 0
    }
    const conflicts = [...entries, ...kitPlan.entries].filter(
      (entry) => entry.action === "conflict",
    )
    const mode = options.overwrite ? "overwrite" : options.keep ? "keep" : null
    if (conflicts.length > 0 && mode === null && io.ask === null) {
      io.error(
        `${conflicts.length} file(s) differ from what this version ships and were changed ` +
          "here; rerun in a terminal to choose, or pass --overwrite or --keep. Nothing written.",
      )
      return 1
    }
    const choices = await InstallPrompt.resolve(conflicts, {
      mode: mode === "keep" ? "skip" : mode,
      ask: io.ask,
      diff: (entry) => InstallCli.diff(claudeDir, entry, io.log),
      log: io.log,
      manifest: {
        files: { ...previous.files, ...(kitPlan.manifest?.files ?? {}) },
        kept: { ...previous.kept, ...(kitPlan.manifest?.kept ?? {}) },
      },
    })
    if (choices === null) {
      io.log("quit: nothing written")
      return 1
    }
    mkdirSync(claudeDir, { recursive: true })
    const base = { version, stacks, hook: settings.record }
    const { manifest, done } = InstallPlan.apply(claudeDir, entries, choices, base)
    const kitDone = InstallCli.applyKits(root, claudeDir, kitPlan, choices, manifest)
    for (const key of Object.keys(done)) done[key].push(...kitDone[key])
    if (settings.changed) writeFileSync(settings.file, settings.text)
    InstallManifest.write(claudeDir, manifest)
    io.log(
      `done: ${done.written.length} written, ${done.removed.length} removed, ` +
        `${done.skipped.length} kept as yours, ${done.orphaned.length} left` +
        (done.blocked.length > 0 ? `, ${done.blocked.length} refused (symlink)` : ""),
    )
    if (done.backedUp.length > 0) {
      io.log(
        `the ${done.backedUp.length} file(s) you overwrote are copied to ` +
          `.claude/${InstallPlan.BACKUP_DIR}/; delete that folder when you no longer need them`,
      )
    }
    if (settings.error !== null && settings.want === "add") {
      io.log(
        `add the commit-hygiene hook to .claude/${InstallSettings.FILE} by hand: ` +
          JSON.stringify({ hooks: { PreToolUse: [InstallSettings.entry()] } }),
      )
    }
    const fixes = [
      ...(ignored.length > 0 ? [".gitignore"] : []),
      ...(tools.length > 0 ? ["the lint and format ignores"] : []),
    ]
    const what = kitPlan.kits.length > 0 ? ".claude/ and the kit files" : ".claude/"
    const commit =
      fixes.length > 0
        ? `Next: fix ${fixes.join(" and ")} as shown above, then commit ${what}`
        : `Next: commit ${what}`
    io.log(
      `${commit} (including ts-house-rules.json), start a new Claude Code ` +
        "session, and run the setup skill for the ESLint presets, house.config.mjs and checks.",
    )
    return 0
  }

  static terminal() {
    if (!process.stdin.isTTY) return { ask: null, close: () => {} }
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    return { ask: (question) => rl.question(question).catch(() => null), close: () => rl.close() }
  }

  static async run(argv, io = {}) {
    const log = io.log ?? console.log
    const error = io.error ?? console.error
    let options
    try {
      options = InstallCli.parse(argv)
    } catch (e) {
      error(e.message)
      return 2
    }
    if (options.help) {
      log(InstallCli.USAGE)
      return 0
    }
    const term = io.ask === undefined ? InstallCli.terminal() : { ask: io.ask, close: () => {} }
    try {
      return await InstallCli.install(options, {
        cwd: io.cwd ?? process.cwd(),
        log,
        error,
        ask: term.ask,
      })
    } catch (e) {
      error(e.message)
      return 1
    } finally {
      term.close()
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

if (InstallCli.isMain(import.meta.url, process.argv[1])) {
  process.exitCode = await InstallCli.run(process.argv.slice(2))
}
