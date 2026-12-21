import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { InstallLink } from "./install-link.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallPlan } from "./install-plan.mjs"

export class InstallClaude {
  static INSTALLED = ["create", "update", "same", "kept", "conflict"]

  static LABELS = {
    link: "link",
    unlink: "unlink",
    left: "not linked (yours is there)",
    blocked: "refused (symlink)",
  }

  static unit(path) {
    if (!path.startsWith("skills/")) return path
    return path.endsWith("/SKILL.md") && path.split("/").length === 3 ? dirname(path) : null
  }

  static units(entries) {
    return entries
      .filter((entry) => InstallClaude.INSTALLED.includes(entry.action))
      .map((entry) => InstallClaude.unit(entry.path))
      .filter((unit) => unit !== null)
      .sort()
  }

  static pointsTo(link, target) {
    if (!InstallLink.is(link)) return false
    if (resolve(dirname(link), readlinkSync(link)) === resolve(target)) return true
    try {
      return realpathSync(link) === realpathSync(target)
    } catch {
      return false
    }
  }

  static files(claudeDir, unit) {
    const walk = (path) => {
      const full = join(claudeDir, path)
      if (!lstatSync(full).isDirectory()) return [path]
      return readdirSync(full).flatMap((name) => walk(`${path}/${name}`))
    }
    return walk(unit)
  }

  static copied(claudeDir, path, copies) {
    const file = join(claudeDir, path)
    return (
      path in copies &&
      lstatSync(file).isFile() &&
      InstallManifest.hash(readFileSync(file)) === copies[path]
    )
  }

  static present(file) {
    return InstallLink.is(file) || existsSync(file)
  }

  static action(claudeDir, agentsDir, unit, copies, going) {
    const parent = dirname(unit)
    if (InstallClaude.pointsTo(claudeDir, agentsDir)) return "shared"
    if (InstallClaude.pointsTo(join(claudeDir, parent), join(agentsDir, parent))) return "shared"
    if (InstallLink.is(claudeDir) || InstallLink.is(join(claudeDir, parent))) return "blocked"
    const file = join(claudeDir, unit)
    if (InstallClaude.pointsTo(file, join(agentsDir, unit))) return "same"
    if (InstallLink.is(file)) return "left"
    if (!existsSync(file)) return "link"
    const files = InstallClaude.files(claudeDir, unit)
    if (files.length > 0 && files.every((path) => InstallClaude.copied(claudeDir, path, copies))) {
      return "refresh"
    }
    return files.every((path) => going.has(path)) ? "link" : "left"
  }

  static plan(claudeDir, agentsDir, entries, manifest, going = new Set()) {
    const units = InstallClaude.units(entries)
    const plan = units.map((path) => ({
      path,
      action: InstallClaude.action(claudeDir, agentsDir, path, manifest.copies, going),
    }))
    const removed = entries
      .filter((entry) => entry.action === "remove")
      .map((entry) => InstallClaude.unit(entry.path))
    for (const path of manifest.links) {
      if (units.includes(path)) continue
      if (!removed.includes(path) && existsSync(join(agentsDir, path))) {
        plan.push({ path, action: "same" })
      } else if (InstallClaude.removable(claudeDir, agentsDir, path, manifest.copies)) {
        plan.push({ path, action: "unlink" })
      }
    }
    return plan
  }

  static removable(claudeDir, agentsDir, unit, copies) {
    if (InstallLink.is(claudeDir) || InstallLink.is(join(claudeDir, dirname(unit)))) return false
    const file = join(claudeDir, unit)
    if (!InstallClaude.present(file)) return false
    if (InstallLink.is(file)) return InstallClaude.pointsTo(file, join(agentsDir, unit))
    return InstallClaude.files(claudeDir, unit).every((path) =>
      InstallClaude.copied(claudeDir, path, copies),
    )
  }

  static remove(claudeDir, unit) {
    const file = join(claudeDir, unit)
    if (InstallLink.is(file)) unlinkSync(file)
    else rmSync(file, { recursive: true })
    InstallPlan.pruneEmpty(claudeDir, unit)
  }

  static clearEmpty(dir) {
    if (InstallLink.is(dir) || !existsSync(dir) || !lstatSync(dir).isDirectory()) return
    for (const name of readdirSync(dir)) InstallClaude.clearEmpty(join(dir, name))
    if (readdirSync(dir).length === 0) rmdirSync(dir)
  }

  static link(claudeDir, agentsDir, unit, symlink = symlinkSync) {
    const file = join(claudeDir, unit)
    const target = join(agentsDir, unit)
    mkdirSync(dirname(file), { recursive: true })
    const type = lstatSync(target).isDirectory() ? "dir" : "file"
    try {
      symlink(relative(dirname(file), target), file, type)
      return {}
    } catch (error) {
      if (error.code === "EEXIST") throw error
    }
    cpSync(target, file, { recursive: true })
    return Object.fromEntries(
      InstallClaude.files(claudeDir, unit).map((path) => [
        path,
        InstallManifest.hash(readFileSync(join(claudeDir, path))),
      ]),
    )
  }

  static apply(claudeDir, agentsDir, plan, copies, symlink = symlinkSync) {
    const done = { links: [], copies: {}, linked: [], left: [] }
    for (const { path, action } of plan) {
      if (action === "unlink") {
        InstallClaude.remove(claudeDir, path)
        continue
      }
      if (action === "same") {
        done.links.push(path)
        for (const [file, hash] of Object.entries(copies)) {
          if (file === path || file.startsWith(`${path}/`)) done.copies[file] = hash
        }
        continue
      }
      if (!["link", "refresh"].includes(action) || !existsSync(join(agentsDir, path))) continue
      if (action === "refresh") InstallClaude.remove(claudeDir, path)
      InstallClaude.clearEmpty(join(claudeDir, path))
      if (InstallClaude.present(join(claudeDir, path))) {
        done.left.push(path)
        continue
      }
      Object.assign(done.copies, InstallClaude.link(claudeDir, agentsDir, path, symlink))
      done.links.push(path)
      if (action === "link") done.linked.push(path)
    }
    return done
  }
}
