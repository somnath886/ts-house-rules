import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { InstallLink } from "./install-link.mjs"

export class InstallManifest {
  static DIR = ".agents"

  static LEGACY_DIR = ".claude"

  static FILE = "ts-house-rules.json"

  static UNIT = /^(?:rules\/house-[a-z0-9-]+\.md|skills\/[a-z0-9-]+)$/

  static SHIPPED = [
    /^rules\/house-[a-z0-9-]+\.md$/,
    /^hooks\/commit-hygiene\.mjs$/,
    /^skills\/[a-z0-9-]+(?:\/[A-Za-z0-9_.-]+)+$/,
    /^agents\/[a-z0-9-]+\.md$/,
  ]

  static NAME = /^[a-z0-9][a-z0-9-]*$/

  static isRelativePath(path) {
    if (typeof path !== "string" || path.length === 0 || path.includes("\\")) return false
    const segments = path.split("/")
    return !segments.some((segment) => segment === "" || segment === "." || segment === "..")
  }

  static isShippedPath(path) {
    return (
      InstallManifest.isRelativePath(path) &&
      InstallManifest.SHIPPED.some((pattern) => pattern.test(path))
    )
  }

  static hash(text) {
    return createHash("sha256").update(text).digest("hex")
  }

  static empty() {
    return {
      version: null,
      stacks: null,
      hook: null,
      settingsCreated: false,
      skip: [],
      declined: [],
      kits: null,
      kitsDir: null,
      files: {},
      kept: {},
      kitFiles: {},
      kitKept: {},
      links: [],
      copies: {},
      ignored: [],
    }
  }

  static names(value) {
    if (!Array.isArray(value)) return []
    return value.filter((name) => typeof name === "string" && InstallManifest.NAME.test(name))
  }

  static units(value) {
    if (!Array.isArray(value)) return []
    return value.filter((unit) => typeof unit === "string" && InstallManifest.UNIT.test(unit))
  }

  static exists(dir) {
    return existsSync(join(dir, InstallManifest.FILE))
  }

  static refuseLinks(baseDir) {
    InstallLink.refuse(
      baseDir,
      basename(baseDir),
      "replace it with a real folder, or pass --dir <project> for the project it belongs to",
    )
    InstallLink.refuse(
      join(baseDir, InstallManifest.FILE),
      `${basename(baseDir)}/${InstallManifest.FILE}`,
      "replace it with a real file or delete it, and rerun",
    )
  }

  static read(baseDir) {
    InstallManifest.refuseLinks(baseDir)
    const file = join(baseDir, InstallManifest.FILE)
    if (!existsSync(file)) return InstallManifest.empty()
    let data
    try {
      data = JSON.parse(readFileSync(file, "utf8"))
    } catch {
      throw new Error(`${InstallManifest.FILE} is not valid JSON; fix or delete it and rerun`)
    }
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new Error(`${InstallManifest.FILE} is not an object; fix or delete it and rerun`)
    }
    const ignored = []
    const map = (value, accept = (path) => InstallManifest.isShippedPath(path)) => {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return {}
      const kept = {}
      for (const [path, hash] of Object.entries(value)) {
        if (accept(path) && typeof hash === "string") kept[path] = hash
        else ignored.push(path)
      }
      return kept
    }
    const relative = (path) => InstallManifest.isRelativePath(path)
    const declined = []
    for (const path of Array.isArray(data.declined) ? data.declined : []) {
      if (InstallManifest.isShippedPath(path)) declined.push(path)
      else ignored.push(String(path))
    }
    return {
      version: typeof data.version === "string" ? data.version : null,
      stacks: Array.isArray(data.stacks) ? data.stacks.filter((s) => typeof s === "string") : null,
      hook: typeof data.hook === "boolean" ? data.hook : null,
      settingsCreated: data.settingsCreated === true,
      skip: InstallManifest.names(data.skip),
      declined,
      kits: Array.isArray(data.kits) ? data.kits.filter((k) => typeof k === "string") : null,
      kitsDir: typeof data.kitsDir === "string" ? data.kitsDir : null,
      files: map(data.files),
      kept: map(data.kept),
      kitFiles: map(data.kitFiles, relative),
      kitKept: map(data.kitKept, relative),
      links: InstallManifest.units(data.links),
      copies: map(data.copies),
      ignored,
    }
  }

  static sorted(map) {
    return Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)))
  }

  static text(manifest) {
    const data = {
      version: manifest.version,
      stacks: manifest.stacks,
      hook: manifest.hook ?? null,
      settingsCreated: manifest.settingsCreated === true,
      skip: [...(manifest.skip ?? [])].sort(),
      declined: [...(manifest.declined ?? [])].sort(),
      kits: manifest.kits ?? null,
      kitsDir: manifest.kitsDir ?? null,
      files: InstallManifest.sorted(manifest.files),
      kept: InstallManifest.sorted(manifest.kept),
      kitFiles: InstallManifest.sorted(manifest.kitFiles ?? {}),
      kitKept: InstallManifest.sorted(manifest.kitKept ?? {}),
      links: [...(manifest.links ?? [])].sort(),
      copies: InstallManifest.sorted(manifest.copies ?? {}),
    }
    return `${JSON.stringify(data, null, 2)}\n`
  }

  static write(baseDir, manifest) {
    InstallManifest.refuseLinks(baseDir)
    writeFileSync(join(baseDir, InstallManifest.FILE), InstallManifest.text(manifest))
  }
}
