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
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { InstallClaude } from "./install-claude.mjs"
import { InstallGitignore } from "./install-gitignore.mjs"
import { InstallKits } from "./install-kits.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallMigrate } from "./install-migrate.mjs"
import { InstallNode } from "./install-node.mjs"
import { InstallPlan } from "./install-plan.mjs"
import { InstallPrompt } from "./install-prompt.mjs"
import { InstallSettings } from "./install-settings.mjs"
import { InstallSkip } from "./install-skip.mjs"
import { InstallStacks } from "./install-stacks.mjs"
import { InstallToolIgnores } from "./install-tool-ignores.mjs"
import { InstallUninstall } from "./install-uninstall.mjs"

export class InstallCli {
  static NAME = "ts-house-rules"

  static USAGE =
    "usage: ts-house-rules [install] [--stacks <list>] [--skip <names>] [--restore <names>] " +
    "[--overwrite | --keep] [--apply-ignores] [--dry-run] " +
    "[--with <kits>] [--kits-dir <dir>] [--dir <project>] [--source <plugin dir>]\n" +
    "       ts-house-rules uninstall [--dry-run] [--dir <project>]"

  static COMMANDS = ["install", "uninstall"]

  static UNINSTALL_FLAGS = ["--dry-run", "--dir", "--help", "-h"]

  static RETIRED = ["--no-hook"]

  static HOOK_SHELVED =
    "warning: --hook is ignored: the commit-hygiene hook is shelved since 0.6.1 and ts-house-rules no longer installs it"

  static SOURCE = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../plugins/ts-house-rules",
  )

  static KITS_SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), "../../kits/src")

  static INSTRUCTIONS = ["AGENTS.md", "CLAUDE.md", "GEMINI.md"]

  static POINTER = [
    "Claude Code loads the rules through the links in .claude/rules/. Other agents need a line in",
    "AGENTS.md, which the installer never writes; to use the rules there, add:",
    "  Before changing code, read every file in .agents/rules/ and follow it.",
  ]

  static VALUES = new Map([
    ["--stacks", "stacks"],
    ["--dir", "dir"],
    ["--source", "source"],
    ["--with", "with"],
    ["--kits-dir", "kitsDir"],
    ["--kits-source", "kitsSource"],
    ["--skip", "skip"],
    ["--restore", "restore"],
  ])

  static SWITCHES = new Map([
    ["--overwrite", "overwrite"],
    ["--keep", "keep"],
    ["--dry-run", "dryRun"],
    ["--apply-ignores", "applyIgnores"],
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
    declined: "declined (deleted here)",
  }

  static DIFF = ["diff", "--no-index", "--no-ext-diff", "--no-textconv"]

  static SKIPPED_LABEL = "left (yours, skipped)"

  static parse(argv) {
    const named = InstallCli.COMMANDS.includes(argv[0])
    const options = {
      command: named ? argv[0] : "install",
      overwrite: false,
      keep: false,
      dryRun: false,
      applyIgnores: false,
      help: false,
      stacks: null,
      dir: null,
      source: null,
      with: null,
      kitsDir: null,
      kitsSource: null,
      skip: null,
      restore: null,
      hookFlag: false,
    }
    const args = named ? argv.slice(1) : argv
    for (let i = 0; i < args.length; i += 1) {
      const flag = args[i]
      if (options.command === "uninstall" && !InstallCli.UNINSTALL_FLAGS.includes(flag)) {
        throw new Error(InstallCli.USAGE)
      }
      if (flag === "--hook") {
        options.hookFlag = true
        continue
      }
      if (InstallCli.RETIRED.includes(flag)) continue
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
    return options
  }

  static version(source) {
    const file = join(source, ".claude-plugin", "plugin.json")
    return JSON.parse(readFileSync(file, "utf8")).version
  }

  static diff(agentsDir, entry, log) {
    const dir = mkdtempSync(join(tmpdir(), "ts-house-rules-"))
    const incoming = join(dir, entry.path.split("/").join("__"))
    writeFileSync(incoming, entry.text)
    try {
      const current = join(entry.base ?? agentsDir, entry.path)
      execFileSync("git", [...InstallCli.DIFF, "--", current, incoming], {
        cwd: dir,
        env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir) },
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

  static migrating(previous) {
    return previous.version !== null && previous.hook !== false
  }

  static settingsPlan(claudeDir, previous) {
    const file = join(claudeDir, InstallSettings.FILE)
    const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null)
    const base = {
      file,
      text: null,
      changed: false,
      remove: false,
      local: false,
      linked: false,
      leftover: false,
      error: null,
    }
    if (!InstallCli.migrating(previous)) return base
    const local = InstallSettings.mentions(read(join(claudeDir, InstallSettings.LOCAL_FILE)))
    const text = read(file)
    if (!InstallPlan.linkFree(claudeDir, InstallSettings.FILE)) {
      return { ...base, local, linked: InstallSettings.mentions(text) }
    }
    try {
      const result = InstallSettings.remove(text)
      const remove =
        result.changed && previous.settingsCreated && InstallSettings.isEmpty(result.text)
      const leftover = !remove && InstallSettings.mentions(result.text)
      return { ...base, ...result, remove, local, leftover }
    } catch (error) {
      return { ...base, text, local, error: InstallSettings.mentions(text) ? error.message : null }
    }
  }

  static hookLeft(claudeDir, entries, previous) {
    const path = InstallSettings.HOOK_FILE
    if (!InstallCli.migrating(previous)) return false
    if (entries.some((entry) => entry.path === path)) return false
    return InstallPlan.linkFree(claudeDir, path) && existsSync(join(claudeDir, path))
  }

  static hookNotice(entries, settings, strayHook) {
    const hookEntry = (actions) =>
      entries.some(
        (entry) => entry.path === InstallSettings.HOOK_FILE && actions.includes(entry.action),
      )
    if (hookEntry(["remove"]) || settings.changed) return InstallSettings.SHELVED
    const left =
      hookEntry(["orphan", "blocked"]) ||
      strayHook ||
      settings.local ||
      settings.linked ||
      settings.leftover ||
      settings.error !== null
    return left ? InstallSettings.SHELVED_LEFT : null
  }

  static reportHook(entries, settings, log, strayHook) {
    const line = (label, text) => log(`  ${label.padEnd(14)} ${text}`)
    const settingsPath = `.claude/${InstallSettings.FILE}`
    if (strayHook) {
      line(
        "left (yours)",
        `.claude/${InstallSettings.HOOK_FILE} (not the copy the installer recorded; delete it ` +
          "unless you run it yourself)",
      )
    }
    if (settings.changed && settings.remove) {
      line("remove", `${settingsPath} (the installer created it and only the hook was in it)`)
    } else if (settings.changed) {
      line("hook removed", settingsPath)
    }
    if (settings.leftover) {
      line(
        "by hand",
        `${settingsPath} still names ${InstallSettings.SCRIPT}; remove that hook there`,
      )
    }
    if (settings.linked) {
      line("refused (symlink)", `${settingsPath} names the hook; remove it there by hand`)
    }
    if (settings.error !== null) {
      line("not changed", `${settingsPath}: ${settings.error}; remove the hook there by hand`)
    }
    if (settings.local) {
      line("by hand", `.claude/${InstallSettings.LOCAL_FILE} names the hook; remove it there`)
    }
    const notice = InstallCli.hookNotice(entries, settings, strayHook)
    if (notice !== null) log(notice)
  }

  static report(entries, log, skip = []) {
    for (const entry of entries) {
      if (InstallCli.isQuiet(entry)) continue
      log(`  ${InstallCli.label(entry, skip).padEnd(14)} ${InstallCli.display(entry)}`)
    }
  }

  static reportLinks(plan, log) {
    for (const { path, action } of plan) {
      const label = InstallClaude.LABELS[action]
      if (label === undefined) continue
      const arrow = action === "link" ? ` -> ${InstallManifest.DIR}/${path}` : ""
      log(`  ${label.padEnd(14)} ${InstallManifest.LEGACY_DIR}/${path}${arrow}`)
    }
  }

  static pointer(root) {
    const mentions = InstallCli.INSTRUCTIONS.some((name) => {
      const file = join(root, name)
      return existsSync(file) && readFileSync(file, "utf8").includes(`${InstallManifest.DIR}/rules`)
    })
    return mentions ? [] : InstallCli.POINTER
  }

  static skipPlan(options, previous, source) {
    const available = InstallSkip.available(source)
    const added =
      options.skip === null ? [] : InstallSkip.checkSkip(InstallSkip.parse(options.skip), available)
    const restored =
      options.restore === null
        ? []
        : InstallSkip.checkRestore(InstallSkip.parse(options.restore), available, previous.skip)
    const both = added.filter((name) => restored.includes(name))
    if (both.length > 0) {
      throw new Error(`${both.join(", ")}: named by both --skip and --restore`)
    }
    return { skip: InstallSkip.merge(previous.skip, added, restored), restored }
  }

  static label(entry, skip = []) {
    const skipped = entry.action === "orphan" && skip.includes(InstallSkip.nameOf(entry.path))
    return skipped ? InstallCli.SKIPPED_LABEL : InstallCli.LABELS[entry.action]
  }

  static isQuiet(entry) {
    return entry.action === "same" || (entry.action === "declined" && !entry.fresh)
  }

  static display(entry) {
    return entry.display ?? `${InstallManifest.DIR}/${entry.path}`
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
      if (InstallCli.isQuiet(entry)) continue
      log(`  ${InstallCli.label(entry).padEnd(14)} ${InstallCli.display(entry)}`)
    }
    if (plan.missing.length > 0) {
      log(`the kits import ${plan.missing.join(", ")}: add it to the project's dependencies`)
    }
  }

  static gitignored(root, entries, links) {
    const paths = entries
      .filter((entry) => !["remove", "orphan", "blocked", "declined"].includes(entry.action))
      .map((entry) => InstallCli.display(entry))
    paths.push(`${InstallManifest.DIR}/${InstallManifest.FILE}`)
    for (const { path, action } of links) {
      if (["link", "refresh", "same"].includes(action)) {
        paths.push(`${InstallManifest.LEGACY_DIR}/${path}`)
      }
    }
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

  static applyKits(root, agentsDir, plan, choices, manifest) {
    manifest.kits = plan.kits.length > 0 ? plan.kits : null
    manifest.kitsDir = plan.kitsDir
    manifest.kitFiles = {}
    manifest.kitKept = {}
    if (plan.layout === null) return InstallPlan.nothingDone()
    const applied = InstallPlan.apply(
      root,
      plan.entries,
      choices,
      {},
      { ...plan.options, backupRoot: agentsDir, backupPrefix: "kits/" },
    )
    manifest.kitFiles = applied.manifest.files
    manifest.kitKept = applied.manifest.kept
    return applied.done
  }

  static reportTools(advice, log) {
    if (advice.length === 0) return
    log("ESLint or Prettier would check the installed rules and skills; add these ignores:")
    for (const line of advice) log(`  ${line}`)
  }

  static reportIgnorePlan(root, ignored, tools, dryRun, log) {
    const file = join(root, InstallGitignore.FILE)
    const text = existsSync(file) ? readFileSync(file, "utf8") : ""
    const plan = InstallGitignore.plan(text, ignored)
    const lines = [
      ...plan.replaced.map((rule) => `${InstallGitignore.FILE}: replace ${rule}`),
      ...plan.added.map((negation) => `${InstallGitignore.FILE}: add ${negation}`),
      ...(tools.prettier === null ? [] : [tools.prettier]),
    ]
    const manual = [
      ...plan.manual.map((rule) => `replace the rule ${rule} (not this folder's .gitignore)`),
      ...(tools.eslint === null ? [] : [tools.eslint]),
    ]
    if (lines.length > 0) {
      log(`--apply-ignores ${dryRun ? "would make" : "makes"} these changes:`)
      for (const line of lines) log(`  ${line}`)
    }
    if (manual.length > 0) {
      log("left for you (--apply-ignores never edits an ESLint config or another ignore file):")
      for (const line of manual) log(`  ${line}`)
    }
  }

  static ignoreEdits(root, ignored, tools) {
    const edits = {
      gitignore: ignored.length > 0 && InstallGitignore.changes(root, ignored),
      prettier: tools.prettier !== null,
    }
    if (edits.gitignore) InstallGitignore.refuseLink(root)
    if (edits.prettier) InstallToolIgnores.refuseLink(root)
    return edits
  }

  static applyIgnores(root, ignored, edits) {
    const changed = []
    if (edits.gitignore) {
      const plan = InstallGitignore.apply(root, ignored)
      if (plan.replaced.length > 0 || plan.added.length > 0) changed.push(InstallGitignore.FILE)
    }
    if (edits.prettier && InstallToolIgnores.applyPrettier(root))
      changed.push(InstallToolIgnores.PRETTIER_IGNORE)
    return changed
  }

  static ignoreWarning(ignored, tools, applied) {
    const parts = []
    if (ignored.length > 0) parts.push(`git ignores ${ignored.length} installed file(s)`)
    const names = [
      ...(tools.eslint === null ? [] : ["ESLint"]),
      ...(tools.prettier === null ? [] : ["Prettier"]),
    ]
    if (names.length > 0) parts.push(`${names.join(" and ")} would process ${InstallManifest.DIR}/`)
    if (parts.length === 0) return null
    const fixable = ignored.length > 0 || tools.prettier !== null
    const fix =
      applied || !fixable
        ? "fix what is listed above by hand (--apply-ignores never edits an ESLint config)"
        : "fix the ignores listed above, or rerun with --apply-ignores " +
          "(it edits .gitignore and .prettierignore, never an ESLint config)"
    return `warning: ${parts.join("; ")}: ${fix}`
  }

  static commitList(claude, kits) {
    const parts = [
      `${InstallManifest.DIR}/`,
      ...(claude ? [`${InstallManifest.LEGACY_DIR}/`] : []),
      ...(kits ? ["the kit files"] : []),
    ]
    return parts.join(" and ")
  }

  static projectRoot(cwd, dir) {
    const root = resolve(cwd, dir ?? ".")
    if (!existsSync(root)) throw new Error(`no such folder: ${root}`)
    const below = relative(cwd, root)
    const inside = below !== "" && below.split(sep)[0] !== ".." && !isAbsolute(below)
    if (inside && !InstallPlan.linkFree(cwd, InstallPlan.posix(below))) {
      throw new Error(
        `refused (symlink): --dir ${dir} passes a symlink and is really ${realpathSync(root)}; ` +
          "pass that path if it is the project you mean",
      )
    }
    return root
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
      return `refusing to install into your home folder (its .agents and .claude hold your user settings); ${hint}`
    }
    if (real === parse(real).root) return `refusing to install into the filesystem root; ${hint}`
    if (!existsSync(join(root, "package.json")) && !existsSync(join(root, ".git"))) {
      return `${root} has no package.json and no .git, so it is not a project root; ${hint}`
    }
    return null
  }

  static async install(options, io) {
    const root = InstallCli.projectRoot(io.cwd, options.dir)
    const problem = InstallCli.projectProblem(root)
    if (problem !== null) throw new Error(problem)
    const source = options.source === null ? InstallCli.SOURCE : resolve(io.cwd, options.source)
    const agentsDir = join(root, InstallManifest.DIR)
    const claudeDir = join(root, InstallManifest.LEGACY_DIR)
    const current = InstallManifest.read(agentsDir)
    const legacy = InstallMigrate.read(claudeDir, agentsDir)
    const upgrades = legacy !== null && !InstallManifest.exists(agentsDir)
    const previous = upgrades ? InstallMigrate.previous(claudeDir, legacy) : current
    const before = legacy ?? InstallManifest.empty()
    const stacks = await InstallCli.chooseStacks(options, previous, root, io)
    const version = InstallCli.version(source)
    const { skip, restored } = InstallCli.skipPlan(options, previous, source)
    const settings = InstallCli.settingsPlan(claudeDir, before)
    const planOptions = {
      declinable: (path) => !InstallSkip.isMandatory(path),
      restore: (path) => InstallSkip.restores(restored, path),
    }
    const sources = InstallSkip.filter(InstallPlan.sources(source, stacks), skip)
    const moves = upgrades ? InstallMigrate.moves(claudeDir, agentsDir, legacy, sources) : new Set()
    Object.assign(planOptions, { moves, movedFrom: claudeDir })
    const leftovers = legacy === null ? [] : InstallMigrate.leftovers(claudeDir, legacy, moves)
    const removals = leftovers.filter((entry) => entry.action === "remove")
    const entries = InstallPlan.build(agentsDir, sources, previous, planOptions)
    const kitsSource =
      options.kitsSource === null ? InstallCli.KITS_SOURCE : resolve(io.cwd, options.kitsSource)
    const kitPlan = InstallCli.kitPlan(root, options, previous, kitsSource)
    const fromVersion = previous.version === null ? "" : ` (installed: ${previous.version})`
    io.log(`ts-house-rules ${version} into ${agentsDir}${fromVersion}`)
    if (options.hookFlag) io.log(InstallCli.HOOK_SHELVED)
    for (const path of previous.ignored) {
      io.log(`  ${"ignored".padEnd(14)} ${InstallManifest.FILE} entry ${JSON.stringify(path)}`)
    }
    io.log(`stacks: ${["core", "security", ...stacks].join(", ")}`)
    if (skip.length > 0) {
      io.log(`skipped: ${skip.join(", ")} (--restore <names> installs them again)`)
    }
    const declined = entries.filter((entry) => entry.action === "declined")
    if (options.dryRun && declined.length > 0) {
      const names = InstallSkip.names(declined.map((entry) => entry.path))
      io.log(`declined: ${names.join(", ")} (deleted here; --restore <names> brings them back)`)
    }
    if (moves.size > 0) {
      io.log(
        `  ${"move".padEnd(14)} ${moves.size} file(s) from ${InstallManifest.LEGACY_DIR}/ ` +
          `to ${InstallManifest.DIR}/`,
      )
    }
    const strayHook = InstallCli.hookLeft(claudeDir, leftovers, before)
    InstallCli.report([...entries, ...leftovers], io.log, skip)
    InstallCli.reportHook(leftovers, settings, io.log, strayHook)
    const going = new Set([...moves, ...removals.map((entry) => entry.path)])
    const links = InstallClaude.plan(claudeDir, agentsDir, entries, previous, going)
    InstallCli.reportLinks(links, io.log)
    InstallCli.reportKits(kitPlan, io.log)
    const installed = [...entries, ...kitPlan.entries]
    const ignored = InstallCli.gitignored(root, installed, links)
    const tools = InstallToolIgnores.findings(root)
    const edits = options.applyIgnores ? InstallCli.ignoreEdits(root, ignored, tools) : null
    if (edits !== null) {
      InstallCli.reportIgnorePlan(root, ignored, tools, options.dryRun, io.log)
    } else {
      InstallCli.reportIgnored(ignored, io.log)
      InstallCli.reportTools(InstallToolIgnores.advice(root), io.log)
    }
    if (options.dryRun) {
      io.log("dry run: nothing written")
      return 0
    }
    const conflicts = installed.filter((entry) => entry.action === "conflict")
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
      diff: (entry) => InstallCli.diff(agentsDir, entry, io.log),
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
    if (settings.changed && settings.remove) rmSync(settings.file)
    else if (settings.changed) writeFileSync(settings.file, settings.text)
    mkdirSync(agentsDir, { recursive: true })
    const base = { version, stacks, hook: false, skip }
    InstallMigrate.move(claudeDir, agentsDir, moves)
    const { manifest, done } = InstallPlan.apply(agentsDir, entries, choices, base, planOptions)
    const kitDone = InstallCli.applyKits(root, agentsDir, kitPlan, choices, manifest)
    const cleared = InstallPlan.apply(claudeDir, leftovers, new Map(), {}).done
    for (const key of Object.keys(done)) done[key].push(...kitDone[key], ...cleared[key])
    const linked = InstallClaude.apply(claudeDir, agentsDir, links, previous.copies)
    manifest.links = linked.links
    manifest.copies = linked.copies
    manifest.settingsCreated = existsSync(settings.file) && previous.settingsCreated
    InstallManifest.write(agentsDir, manifest)
    if (legacy !== null) rmSync(join(claudeDir, InstallManifest.FILE), { force: true })
    const copied = linked.links.filter((unit) =>
      Object.keys(linked.copies).some((path) => path === unit || path.startsWith(`${unit}/`)),
    )
    if (copied.length > 0) {
      io.log(
        `this system refused symlinks, so ${copied.length} link(s) in ` +
          `${InstallManifest.LEGACY_DIR}/ are copies; rerun the installer after changing ` +
          `${InstallManifest.DIR}/ to refresh them`,
      )
    }
    for (const line of InstallCli.pointer(root)) io.log(line)
    const ignoreFiles = edits === null ? [] : InstallCli.applyIgnores(root, ignored, edits)
    io.log(
      `done: ${done.written.length} written, ${done.removed.length} removed, ` +
        `${done.skipped.length} kept as yours, ${done.orphaned.length} left` +
        (done.declined.length > 0 ? `, ${done.declined.length} declined` : "") +
        (done.blocked.length > 0 ? `, ${done.blocked.length} refused (symlink)` : ""),
    )
    if (done.declined.length > 0) {
      const names = InstallSkip.names(done.declined)
      io.log(
        `${names.join(", ")}: deleted here since the last install, so left out from now on; ` +
          "--restore <names> brings them back",
      )
    }
    if (done.backedUp.length > 0) {
      io.log(
        `the ${done.backedUp.length} file(s) you overwrote are copied to ` +
          `${InstallManifest.DIR}/${InstallPlan.BACKUP_DIR}/; delete that folder when you no longer need them`,
      )
    }
    const left = options.applyIgnores ? InstallCli.gitignored(root, installed, links) : ignored
    const toolsLeft = options.applyIgnores ? InstallToolIgnores.findings(root) : tools
    const fixes = [
      ...(left.length > 0 ? [".gitignore"] : []),
      ...(toolsLeft.eslint !== null || toolsLeft.prettier !== null
        ? ["the lint and format ignores"]
        : []),
    ]
    const what = [
      InstallCli.commitList(linked.links.length > 0 || legacy !== null, kitPlan.kits.length > 0),
      ...ignoreFiles.map((file) => `and ${file}`),
    ].join(" ")
    const commit =
      fixes.length > 0
        ? `Next: fix ${fixes.join(" and ")} as shown above, then commit ${what}`
        : `Next: commit ${what}`
    io.log(
      `${commit} (including ts-house-rules.json), start a new session ` +
        "of your agent, and run the setup skill for the ESLint presets, house.config.mjs and checks.",
    )
    const warning = InstallCli.ignoreWarning(left, toolsLeft, options.applyIgnores)
    if (warning !== null) io.log(warning)
    return 0
  }

  static uninstall(options, io) {
    const root = InstallCli.projectRoot(io.cwd, options.dir)
    const agentsDir = join(root, InstallManifest.DIR)
    const claudeDir = join(root, InstallManifest.LEGACY_DIR)
    const legacy = !InstallManifest.exists(agentsDir) && InstallManifest.exists(claudeDir)
    const name = legacy ? InstallManifest.LEGACY_DIR : InstallManifest.DIR
    const dir = join(root, name)
    if (!InstallManifest.exists(dir)) {
      throw new Error(`nothing to uninstall: ${dir} has no ${InstallManifest.FILE}`)
    }
    const manifest = InstallManifest.read(dir)
    const entries = InstallUninstall.entries(dir, manifest)
    const links = InstallUninstall.links(claudeDir, agentsDir, manifest)
    const settings = InstallUninstall.settings(claudeDir, manifest)
    const line = (label, text) => io.log(`  ${label.padEnd(14)} ${text}`)
    const fromVersion = manifest.version === null ? "" : ` (installed: ${manifest.version})`
    io.log(`ts-house-rules uninstall from ${dir}${fromVersion}`)
    for (const path of manifest.ignored) {
      line("ignored", `${InstallManifest.FILE} entry ${JSON.stringify(path)}`)
    }
    for (const entry of entries) {
      line(InstallUninstall.LABELS[entry.action], `${name}/${entry.path}`)
    }
    for (const unit of links) line("unlink", `${InstallManifest.LEGACY_DIR}/${unit}`)
    const settingsPath = `.claude/${InstallSettings.FILE}`
    if (settings.action === "delete") {
      line("remove", `${settingsPath} (the installer created it and only the hook is in it)`)
    } else if (settings.action === "write") {
      line("hook removed", settingsPath)
    } else if (settings.action === "error") {
      line("not changed", `${settingsPath}: ${settings.error}; remove the hook there by hand`)
    }
    if (settings.local) {
      line("by hand", `.claude/${InstallSettings.LOCAL_FILE} registers the hook; remove it there`)
    }
    const kitFiles = [...Object.keys(manifest.kitFiles), ...Object.keys(manifest.kitKept)]
      .filter((path) => existsSync(join(root, path)))
      .sort()
    for (const path of kitFiles) line("left (kit file)", path)
    line("remove", `${name}/${InstallManifest.FILE}`)
    const backup = existsSync(join(dir, InstallPlan.BACKUP_DIR))
    if (backup) line("left", `${name}/${InstallPlan.BACKUP_DIR}/`)
    if (options.dryRun) {
      io.log("dry run: nothing removed")
      return 0
    }
    InstallUninstall.unlink(claudeDir, links)
    const done = InstallUninstall.apply(dir, entries, settings)
    io.log(
      `done: ${done.removed.length} removed, ${done.left.length} left` +
        (done.blocked.length > 0 ? `, ${done.blocked.length} refused (symlink)` : ""),
    )
    if (kitFiles.length > 0) {
      io.log(`the ${kitFiles.length} kit file(s) stay: your code imports them, so they are yours`)
    }
    if (InstallUninstall.ignoreLinesLeft(root)) {
      io.log(
        "the .agents and .claude lines in .gitignore and .prettierignore stay; remove them if you no longer need them",
      )
    }
    if (backup) {
      const yours = done.removed.filter((path) =>
        existsSync(join(dir, InstallPlan.backupPath(path))),
      )
      io.log(
        `the copies earlier installs made are still in ${name}/${InstallPlan.BACKUP_DIR}/; ` +
          "nothing was restored from it" +
          (yours.length > 0 ? ` (your own version of ${yours.join(", ")} is there)` : ""),
      )
    }
    return 0
  }

  static async terminal() {
    if (!process.stdin.isTTY) return { ask: null, close: () => {} }
    const { createInterface } = await import("node:readline/promises")
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    return { ask: (question) => rl.question(question).catch(() => null), close: () => rl.close() }
  }

  static async run(argv, io = {}) {
    const log = io.log ?? console.log
    const error = io.error ?? console.error
    const problem = InstallNode.problem(io.node ?? process.versions.node)
    if (problem !== null) {
      error(problem)
      return 1
    }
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
    const cwd = io.cwd ?? process.cwd()
    if (options.command === "uninstall") {
      try {
        return InstallCli.uninstall(options, { cwd, log, error })
      } catch (e) {
        error(e.message)
        return 1
      }
    }
    const term =
      io.ask === undefined ? await InstallCli.terminal() : { ask: io.ask, close: () => {} }
    try {
      return await InstallCli.install(options, { cwd, log, error, ask: term.ask })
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
