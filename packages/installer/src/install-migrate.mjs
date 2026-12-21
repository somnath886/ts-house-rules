import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs"
import { dirname, join, relative } from "node:path"
import { InstallClaude } from "./install-claude.mjs"
import { InstallManifest } from "./install-manifest.mjs"
import { InstallPlan } from "./install-plan.mjs"

export class InstallMigrate {
  static read(claudeDir, agentsDir) {
    if (InstallClaude.pointsTo(claudeDir, agentsDir)) return null
    InstallManifest.refuseLinks(claudeDir)
    return InstallManifest.exists(claudeDir) ? InstallManifest.read(claudeDir) : null
  }

  static previous(claudeDir, legacy) {
    const pick = (map) =>
      Object.fromEntries(
        Object.entries(map).filter(([path]) => InstallPlan.linkFree(claudeDir, path)),
      )
    return { ...legacy, files: pick(legacy.files), kept: pick(legacy.kept) }
  }

  static files(dir) {
    if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return []
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name)
      return entry.isDirectory() ? InstallMigrate.files(full) : [full]
    })
  }

  static moves(claudeDir, agentsDir, legacy, sources) {
    const recorded = (path) => path in legacy.files || path in legacy.kept
    const candidates = new Set()
    for (const path of sources.keys()) {
      if (!recorded(path) || !InstallPlan.linkFree(claudeDir, path)) continue
      if (!path.startsWith("skills/")) {
        candidates.add(path)
        continue
      }
      const folder = join(claudeDir, ...path.split("/").slice(0, 2))
      for (const file of InstallMigrate.files(folder)) {
        candidates.add(InstallPlan.posix(relative(claudeDir, file)))
      }
    }
    const movable = (path) => {
      const file = join(claudeDir, path)
      if (!existsSync(file) || !lstatSync(file).isFile()) return false
      if (existsSync(join(agentsDir, path)) || !InstallPlan.linkFree(agentsDir, path)) return false
      const dropped = path in legacy.files && !sources.has(path)
      return !dropped || InstallManifest.hash(readFileSync(file, "utf8")) !== legacy.files[path]
    }
    return new Set([...candidates].filter(movable).sort())
  }

  static leftovers(claudeDir, legacy, moves) {
    const files = Object.fromEntries(
      Object.entries(legacy.files).filter(([path]) => !moves.has(path)),
    )
    return InstallPlan.build(claudeDir, new Map(), { files, kept: {}, declined: [] }).map(
      (entry) => ({ ...entry, display: `${InstallManifest.LEGACY_DIR}/${entry.path}` }),
    )
  }

  static move(claudeDir, agentsDir, moves) {
    for (const path of moves) {
      const from = join(claudeDir, path)
      const to = join(agentsDir, path)
      mkdirSync(dirname(to), { recursive: true })
      try {
        renameSync(from, to)
      } catch (error) {
        if (error.code !== "EXDEV") throw error
        cpSync(from, to)
        rmSync(from)
      }
      InstallPlan.pruneEmpty(claudeDir, path)
    }
  }
}
