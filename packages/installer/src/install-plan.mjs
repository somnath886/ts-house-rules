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
  static ALWAYS = ["core", "security"]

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
    sources.set(InstallPlan.HOOK.to, readFileSync(join(sourceDir, InstallPlan.HOOK.from), "utf8"))
    return sources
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

  static safe(claudeDir, path) {
    return InstallManifest.isShippedPath(path) && InstallPlan.linkFree(claudeDir, path)
  }

  static read(claudeDir, path) {
    const file = join(claudeDir, path)
    return existsSync(file) ? readFileSync(file, "utf8") : null
  }

  static build(claudeDir, sources, manifest) {
    const entries = []
    for (const [path, text] of sources) {
      const upstream = InstallManifest.hash(text)
      if (!InstallPlan.safe(claudeDir, path)) {
        entries.push({ path, action: "blocked", text, upstream })
        continue
      }
      const current = InstallPlan.read(claudeDir, path)
      let action
      if (current === null) action = "create"
      else if (current === text) action = "same"
      else if (manifest.files[path] === InstallManifest.hash(current)) action = "update"
      else if (manifest.kept[path] === upstream) action = "kept"
      else action = "conflict"
      entries.push({ path, action, text, upstream })
    }
    for (const path of Object.keys(manifest.files)) {
      if (sources.has(path)) continue
      if (!InstallPlan.safe(claudeDir, path)) {
        entries.push({ path, action: "blocked", text: null, upstream: null })
        continue
      }
      const current = InstallPlan.read(claudeDir, path)
      if (current === null) continue
      const action = manifest.files[path] === InstallManifest.hash(current) ? "remove" : "orphan"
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

  static backupPath(path) {
    return `${InstallPlan.BACKUP_DIR}/${path}`
  }

  static backup(claudeDir, path) {
    const target = InstallPlan.backupPath(path)
    if (!InstallPlan.linkFree(claudeDir, target)) return false
    const file = join(claudeDir, target)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, readFileSync(join(claudeDir, path)))
    return true
  }

  static apply(claudeDir, entries, choices, base) {
    const manifest = { ...base, files: {}, kept: {} }
    const done = { written: [], removed: [], skipped: [], orphaned: [], blocked: [], backedUp: [] }
    for (const entry of entries) {
      const file = join(claudeDir, entry.path)
      const overwrite = entry.action === "conflict" && choices.get(entry.path) === "overwrite"
      const touches = ["create", "update", "remove"].includes(entry.action) || overwrite
      if (entry.action === "blocked" || (touches && !InstallPlan.safe(claudeDir, entry.path))) {
        done.blocked.push(entry.path)
      } else if (overwrite && !InstallPlan.backup(claudeDir, entry.path)) {
        done.blocked.push(entry.path)
      } else if (["create", "update"].includes(entry.action) || overwrite) {
        if (overwrite) done.backedUp.push(entry.path)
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
      }
    }
    return { manifest, done }
  }
}
