import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { InstallGitignore } from "./install-gitignore.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallPlan } from "./install-plan.mjs"
import { InstallSettings } from "./install-settings.mjs"

export class InstallUninstall {
  static LABELS = {
    remove: "remove",
    changed: "left (changed here)",
    kept: "left (yours)",
    blocked: "refused (symlink)",
  }

  static entries(claudeDir, manifest) {
    const entries = []
    for (const [path, hash] of Object.entries(manifest.files)) {
      if (!InstallPlan.safe(claudeDir, path)) {
        entries.push({ path, action: "blocked" })
        continue
      }
      const current = InstallPlan.read(claudeDir, path)
      if (current === null) continue
      entries.push({ path, action: InstallManifest.hash(current) === hash ? "remove" : "changed" })
    }
    for (const path of Object.keys(manifest.kept)) {
      if (path in manifest.files || !InstallPlan.safe(claudeDir, path)) continue
      if (InstallPlan.read(claudeDir, path) !== null) entries.push({ path, action: "kept" })
    }
    return entries.sort((a, b) => (a.path < b.path ? -1 : 1))
  }

  static settings(claudeDir, manifest) {
    const file = join(claudeDir, InstallSettings.FILE)
    const local = join(claudeDir, InstallSettings.LOCAL_FILE)
    const base = { file, action: "none", text: null, error: null, local: false }
    if (manifest.hook === false) return base
    base.local = existsSync(local) && InstallSettings.mentions(readFileSync(local, "utf8"))
    if (!existsSync(file)) return base
    const text = readFileSync(file, "utf8")
    if (!InstallPlan.linkFree(claudeDir, InstallSettings.FILE)) {
      if (!InstallSettings.mentions(text)) return base
      return { ...base, action: "error", error: "it is a symlink" }
    }
    try {
      const result = InstallSettings.remove(text)
      if (manifest.settingsCreated && InstallSettings.isEmpty(result.text)) {
        return { ...base, action: "delete" }
      }
      return result.changed ? { ...base, action: "write", text: result.text } : base
    } catch (error) {
      return InstallSettings.mentions(text)
        ? { ...base, action: "error", error: error.message }
        : base
    }
  }

  static ignoreLinesLeft(root) {
    const file = join(root, InstallGitignore.FILE)
    if (!existsSync(file)) return false
    const line = InstallGitignore.negation(`${InstallGitignore.DIR}/${InstallManifest.FILE}`)
    return readFileSync(file, "utf8").split(/\r?\n/).includes(line)
  }

  static apply(claudeDir, entries, settings) {
    const done = { removed: [], left: [], blocked: [] }
    for (const entry of entries) {
      if (entry.action === "blocked") done.blocked.push(entry.path)
      else if (entry.action !== "remove") done.left.push(entry.path)
      else if (!InstallPlan.safe(claudeDir, entry.path)) done.blocked.push(entry.path)
      else {
        rmSync(join(claudeDir, entry.path))
        InstallPlan.pruneEmpty(claudeDir, entry.path)
        done.removed.push(entry.path)
      }
    }
    if (settings.action === "delete") rmSync(settings.file)
    if (settings.action === "write") writeFileSync(settings.file, settings.text)
    rmSync(join(claudeDir, InstallManifest.FILE), { force: true })
    if (existsSync(claudeDir) && readdirSync(claudeDir).length === 0) rmdirSync(claudeDir)
    return done
  }
}
