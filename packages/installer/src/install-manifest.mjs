import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export class InstallManifest {
  static FILE = "ts-house-rules.json"

  static hash(text) {
    return createHash("sha256").update(text).digest("hex")
  }

  static empty() {
    return { version: null, stacks: null, files: {}, kept: {} }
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
    const map = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value) ? value : {}
    return {
      version: typeof data.version === "string" ? data.version : null,
      stacks: Array.isArray(data.stacks) ? data.stacks.filter((s) => typeof s === "string") : null,
      files: map(data.files),
      kept: map(data.kept),
    }
  }

  static sorted(map) {
    return Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)))
  }

  static text(manifest) {
    const data = {
      version: manifest.version,
      stacks: manifest.stacks,
      files: InstallManifest.sorted(manifest.files),
      kept: InstallManifest.sorted(manifest.kept),
    }
    return `${JSON.stringify(data, null, 2)}\n`
  }

  static write(claudeDir, manifest) {
    writeFileSync(join(claudeDir, InstallManifest.FILE), InstallManifest.text(manifest))
  }
}
