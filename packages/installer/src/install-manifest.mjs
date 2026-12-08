import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export class InstallManifest {
  static FILE = "ts-house-rules.json"

  static SHIPPED = [
    /^rules\/house-[a-z0-9-]+\.md$/,
    /^hooks\/commit-hygiene\.mjs$/,
    /^skills\/[a-z0-9-]+(?:\/[A-Za-z0-9_.-]+)+$/,
  ]

  static isShippedPath(path) {
    if (typeof path !== "string" || path.includes("\\")) return false
    const segments = path.split("/")
    if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
      return false
    }
    return InstallManifest.SHIPPED.some((pattern) => pattern.test(path))
  }

  static hash(text) {
    return createHash("sha256").update(text).digest("hex")
  }

  static empty() {
    return { version: null, stacks: null, hook: null, files: {}, kept: {}, ignored: [] }
  }

  static read(claudeDir) {
    const file = join(claudeDir, InstallManifest.FILE)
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
    const map = (value) => {
      if (value === null || typeof value !== "object" || Array.isArray(value)) return {}
      const kept = {}
      for (const [path, hash] of Object.entries(value)) {
        if (InstallManifest.isShippedPath(path) && typeof hash === "string") kept[path] = hash
        else ignored.push(path)
      }
      return kept
    }
    return {
      version: typeof data.version === "string" ? data.version : null,
      stacks: Array.isArray(data.stacks) ? data.stacks.filter((s) => typeof s === "string") : null,
      hook: typeof data.hook === "boolean" ? data.hook : null,
      files: map(data.files),
      kept: map(data.kept),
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
      files: InstallManifest.sorted(manifest.files),
      kept: InstallManifest.sorted(manifest.kept),
    }
    return `${JSON.stringify(data, null, 2)}\n`
  }

  static write(claudeDir, manifest) {
    writeFileSync(join(claudeDir, InstallManifest.FILE), InstallManifest.text(manifest))
  }
}
