import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export class InstallStacks {
  static ALL = ["next", "vite", "shadcn", "library"]

  static parse(text) {
    const stacks = text
      .split(/[\s,]+/)
      .map((stack) => stack.trim().toLowerCase())
      .filter((stack) => stack.length > 0)
    const unknown = stacks.filter((stack) => !InstallStacks.ALL.includes(stack))
    if (unknown.length > 0) {
      throw new Error(
        `unknown stack: ${unknown.join(", ")} (expected ${InstallStacks.ALL.join(", ")})`,
      )
    }
    return InstallStacks.ordered(stacks)
  }

  static ordered(stacks) {
    return InstallStacks.ALL.filter((stack) => stacks.includes(stack))
  }

  static readJson(file) {
    if (!existsSync(file)) return null
    try {
      return JSON.parse(readFileSync(file, "utf8"))
    } catch {
      return null
    }
  }

  static childFolders(root, folder) {
    const dir = join(root, folder)
    if (!existsSync(dir)) return []
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(dir, entry.name))
  }

  static packageFolders(root) {
    return [
      root,
      ...InstallStacks.childFolders(root, "apps"),
      ...InstallStacks.childFolders(root, "packages"),
    ]
  }

  static dependsOn(pkg, name) {
    if (pkg === null) return false
    return [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies].some(
      (deps) => deps !== null && typeof deps === "object" && name in deps,
    )
  }

  static hasFile(folder, pattern) {
    if (!existsSync(folder)) return false
    return readdirSync(folder).some((name) => pattern.test(name))
  }

  static listsPackages(yaml) {
    const lines = yaml.split(/\r?\n/)
    for (let i = 0; i < lines.length; i += 1) {
      const match = /^packages\s*:\s*(.*?)\s*(?:#.*)?$/.exec(lines[i])
      if (match === null) continue
      if (match[1].length > 0) return /^\[\s*["']?[^\s\]"']/.test(match[1])
      for (let j = i + 1; j < lines.length; j += 1) {
        const line = lines[j]
        if (/^\s*(?:#.*)?$/.test(line)) continue
        if (!/^\s/.test(line)) return false
        if (/^\s+-\s*["']?[^\s"'#]/.test(line)) return true
      }
      return false
    }
    return false
  }

  static declaresWorkspaces(pkg) {
    if (pkg === null) return false
    const field = pkg.workspaces
    const list = Array.isArray(field) ? field : field?.packages
    return Array.isArray(list) && list.length > 0
  }

  static detect(root) {
    const folders = InstallStacks.packageFolders(root)
    const packages = folders.map((folder) => InstallStacks.readJson(join(folder, "package.json")))
    const any = (name) => packages.some((pkg) => InstallStacks.dependsOn(pkg, name))
    const found = []
    const next =
      any("next") || folders.some((folder) => InstallStacks.hasFile(folder, /^next\.config\./))
    if (next) found.push("next")
    const vite = folders.some(
      (folder, index) =>
        InstallStacks.hasFile(folder, /^vite\.config\./) &&
        !InstallStacks.dependsOn(packages[index], "next"),
    )
    if (vite || (any("vite") && !next)) found.push("vite")
    if (folders.some((folder) => existsSync(join(folder, "components.json")))) found.push("shadcn")
    const rootPackage = packages[0]
    const pnpmWorkspace = join(root, "pnpm-workspace.yaml")
    const workspace =
      (existsSync(pnpmWorkspace) &&
        InstallStacks.listsPackages(readFileSync(pnpmWorkspace, "utf8"))) ||
      InstallStacks.declaresWorkspaces(rootPackage) ||
      InstallStacks.childFolders(root, "packages").some((folder) =>
        existsSync(join(folder, "package.json")),
      )
    if (workspace) found.push("library")
    return InstallStacks.ordered(found)
  }
}
