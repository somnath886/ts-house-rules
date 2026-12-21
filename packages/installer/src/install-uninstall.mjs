import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { InstallClaude } from "./install-claude.mjs"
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

  static entries(baseDir, manifest) {
    const entries = []
    for (const [path, hash] of Object.entries(manifest.files)) {
      if (!InstallPlan.safe(baseDir, path)) {
        entries.push({ path, action: "blocked" })
        continue
      }
      const current = InstallPlan.read(baseDir, path)
      if (current === null) continue
      entries.push({ path, action: InstallManifest.hash(current) === hash ? "remove" : "changed" })
    }
    for (const path of Object.keys(manifest.kept)) {
      if (path in manifest.files || !InstallPlan.safe(baseDir, path)) continue
      if (InstallPlan.read(baseDir, path) !== null) entries.push({ path, action: "kept" })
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
    const lines = readFileSync(file, "utf8").split(/\r?\n/)
    return [InstallManifest.DIR, InstallManifest.LEGACY_DIR].some((dir) =>
      lines.includes(InstallGitignore.negation(`${dir}/${InstallManifest.FILE}`)),
    )
  }

  static links(claudeDir, agentsDir, manifest) {
    return manifest.links.filter((unit) =>
      InstallClaude.removable(claudeDir, agentsDir, unit, manifest.copies),
    )
  }

  static unlink(claudeDir, units) {
    for (const unit of units) InstallClaude.remove(claudeDir, unit)
    if (units.length > 0 && existsSync(claudeDir) && readdirSync(claudeDir).length === 0) {
      rmdirSync(claudeDir)
    }
  }

  static apply(baseDir, entries, settings) {
    const done = { removed: [], left: [], blocked: [] }
    for (const entry of entries) {
      if (entry.action === "blocked") done.blocked.push(entry.path)
      else if (entry.action !== "remove") done.left.push(entry.path)
      else if (!InstallPlan.safe(baseDir, entry.path)) done.blocked.push(entry.path)
      else {
        rmSync(join(baseDir, entry.path))
        InstallPlan.pruneEmpty(baseDir, entry.path)
        done.removed.push(entry.path)
      }
    }
    if (settings.action === "delete") rmSync(settings.file)
    if (settings.action === "write") writeFileSync(settings.file, settings.text)
    rmSync(join(baseDir, InstallManifest.FILE), { force: true })
    if (existsSync(baseDir) && readdirSync(baseDir).length === 0) rmdirSync(baseDir)
    return done
  }
}
