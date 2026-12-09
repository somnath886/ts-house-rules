import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { InstallManifest } from "./install-manifest.mjs"

export class InstallPlan {
  static ALWAYS = ["core", "security", "agents"]

  static HOOK = { from: "scripts/commit-hygiene.mjs", to: "hooks/commit-hygiene.mjs" }

  static BACKUP_DIR = "ts-house-rules-backup"

  static walk(dir) {
    const files = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) files.push(...InstallPlan.walk(full))
      else if (entry.isFile()) files.push(full)
    }
    return files
  }

  static posix(file) {
    return file.split(sep).join("/")
  }

  static sources(sourceDir, stacks) {
    const sources = new Map()
    for (const name of [...InstallPlan.ALWAYS, ...stacks]) {
      const file = `rules/house-${name}.md`
      sources.set(file, readFileSync(join(sourceDir, file), "utf8"))
    }
    const skills = join(sourceDir, "skills")
    for (const file of InstallPlan.walk(skills).sort()) {
      const path = InstallPlan.posix(relative(sourceDir, file))
      sources.set(path, readFileSync(file, "utf8"))
    }
    for (const name of InstallPlan.agentNames(sourceDir)) {
      const file = `agents/${name}.md`
      sources.set(file, readFileSync(join(sourceDir, file), "utf8"))
    }
    sources.set(InstallPlan.HOOK.to, readFileSync(join(sourceDir, InstallPlan.HOOK.from), "utf8"))
    return sources
  }

  static agentNames(sourceDir) {
    const dir = join(sourceDir, "agents")
    if (!existsSync(dir)) return []
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^[a-z0-9-]+\.md$/.test(entry.name))
      .map((entry) => entry.name.replace(/\.md$/, ""))
      .sort()
  }

  static linkFree(claudeDir, path) {
    let current = claudeDir
    for (const segment of path.split("/")) {
      current = join(current, segment)
      let stat
      try {
        stat = lstatSync(current)
      } catch {
        return true
      }
      if (stat.isSymbolicLink()) return false
    }
    return true
  }

  static DEFAULTS = {
    allowed: (path) => InstallManifest.isShippedPath(path),
    removes: true,
    normalize: (text) => text,
    backupUpdates: false,
    declinable: () => false,
    restore: () => false,
  }

  static BACKUP_LIMIT = 1000

  static options(options) {
    return { ...InstallPlan.DEFAULTS, ...options }
  }

  static safe(claudeDir, path, allowed = InstallPlan.DEFAULTS.allowed) {
    return allowed(path) && InstallPlan.linkFree(claudeDir, path)
  }

  static read(claudeDir, path) {
    const file = join(claudeDir, path)
    return existsSync(file) ? readFileSync(file, "utf8") : null
  }

  static build(claudeDir, sources, manifest, options = {}) {
    const { allowed, removes, normalize, declinable, restore } = InstallPlan.options(options)
    const fingerprint = (text) => InstallManifest.hash(normalize(text))
    const declined = manifest.declined ?? []
    const entries = []
    for (const [path, text] of sources) {
      const upstream = fingerprint(text)
      if (!InstallPlan.safe(claudeDir, path, allowed)) {
        entries.push({ path, action: "blocked", text, upstream })
        continue
      }
      const current = InstallPlan.read(claudeDir, path)
      const known = path in manifest.files || path in manifest.kept || declined.includes(path)
      if (current === null && known && declinable(path) && !restore(path)) {
        entries.push({ path, action: "declined", text, upstream, fresh: !declined.includes(path) })
        continue
      }
      let action
      if (current === null) action = "create"
      else if (current === text || fingerprint(current) === upstream) action = "same"
      else if (manifest.files[path] === fingerprint(current)) action = "update"
      else if (manifest.kept[path] === upstream) action = "kept"
      else action = "conflict"
      entries.push({ path, action, text, upstream })
    }
    for (const path of Object.keys(manifest.files)) {
      if (sources.has(path)) continue
      if (!InstallPlan.safe(claudeDir, path, allowed)) {
        entries.push({ path, action: "blocked", text: null, upstream: null })
        continue
      }
      const current = InstallPlan.read(claudeDir, path)
      if (current === null) continue
      const unchanged = manifest.files[path] === fingerprint(current)
      const action = removes && unchanged ? "remove" : "orphan"
      entries.push({ path, action, text: null, upstream: null })
    }
    return entries
  }

  static count(entries) {
    const counts = {}
    for (const entry of entries) counts[entry.action] = (counts[entry.action] ?? 0) + 1
    return counts
  }

  static pruneEmpty(claudeDir, path) {
    let dir = dirname(join(claudeDir, path))
    while (dir.startsWith(claudeDir + sep) && existsSync(dir) && readdirSync(dir).length === 0) {
      rmdirSync(dir)
      dir = dirname(dir)
    }
  }

  static backupPath(path, prefix = "") {
    return `${InstallPlan.BACKUP_DIR}/${prefix}${path}`
  }

  static backup(claudeDir, path, options = {}) {
    const root = options.backupRoot ?? claudeDir
    const target = InstallPlan.backupPath(path, options.backupPrefix ?? "")
    const content = readFileSync(join(claudeDir, path))
    for (let copy = 0; copy < InstallPlan.BACKUP_LIMIT; copy += 1) {
      const candidate = copy === 0 ? target : `${target}.${copy}`
      if (!InstallPlan.linkFree(root, candidate)) return null
      const file = join(root, candidate)
      if (!existsSync(file)) {
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, content)
        return candidate
      }
      if (lstatSync(file).isFile() && readFileSync(file).equals(content)) return candidate
    }
    return null
  }

  static apply(claudeDir, entries, choices, base, options = {}) {
    const { allowed, backupUpdates } = InstallPlan.options(options)
    const manifest = { ...base, files: {}, kept: {}, declined: [] }
    const done = InstallPlan.nothingDone()
    for (const entry of entries) {
      const file = join(claudeDir, entry.path)
      const overwrite = entry.action === "conflict" && choices.get(entry.path) === "overwrite"
      const touches = ["create", "update", "remove"].includes(entry.action) || overwrite
      const replaces = overwrite || (backupUpdates && entry.action === "update")
      const safe = !touches || InstallPlan.safe(claudeDir, entry.path, allowed)
      const current = replaces && safe ? InstallPlan.read(claudeDir, entry.path) : null
      const backsUp = current !== null && current !== entry.text
      if (entry.action === "blocked" || !safe) {
        done.blocked.push(entry.path)
      } else if (backsUp && InstallPlan.backup(claudeDir, entry.path, options) === null) {
        done.blocked.push(entry.path)
      } else if (["create", "update"].includes(entry.action) || overwrite) {
        if (backsUp) done.backedUp.push(entry.path)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, entry.text)
        manifest.files[entry.path] = entry.upstream
        done.written.push(entry.path)
      } else if (entry.action === "same") {
        manifest.files[entry.path] = entry.upstream
      } else if (entry.action === "kept" || entry.action === "conflict") {
        manifest.kept[entry.path] = entry.upstream
        done.skipped.push(entry.path)
      } else if (entry.action === "remove") {
        rmSync(file)
        InstallPlan.pruneEmpty(claudeDir, entry.path)
        done.removed.push(entry.path)
      } else if (entry.action === "orphan") {
        done.orphaned.push(entry.path)
      } else if (entry.action === "declined") {
        manifest.declined.push(entry.path)
        if (entry.fresh) done.declined.push(entry.path)
      }
    }
    return { manifest, done }
  }

  static nothingDone() {
    return {
      written: [],
      removed: [],
      skipped: [],
      orphaned: [],
      blocked: [],
      backedUp: [],
      declined: [],
    }
  }
}
