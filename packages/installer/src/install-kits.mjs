import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { InstallStacks } from "./install-stacks.mjs"

export class InstallKits {
  static ALL = ["result", "api-client"]

  static REQUIRES = { result: [], "api-client": ["result"] }

  static RESULT_IMPORT = 'from "../result"'

  static AXIOS_FILE = /^api\/axios-api-transport\./

  static normalize(text) {
    return text
      .replace(/\s+/g, "")
      .replace(/;/g, "")
      .replace(/'/g, '"')
      .replace(/,(?=[)\]}>])/g, "")
      .replace(/\(([A-Za-z_$][\w$]*)\)=>/g, "$1=>")
  }

  static parse(text) {
    const names = text
      .split(/[\s,]+/)
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name.length > 0)
    if (names.length === 1 && names[0] === "none") return []
    const unknown = names.filter((name) => !InstallKits.ALL.includes(name))
    if (unknown.length > 0) {
      throw new Error(`unknown kit: ${unknown.join(", ")} (expected ${InstallKits.ALL.join(", ")})`)
    }
    return InstallKits.withRequired(names)
  }

  static withRequired(names) {
    const wanted = new Set(names)
    for (const name of names) for (const need of InstallKits.REQUIRES[name] ?? []) wanted.add(need)
    return InstallKits.ALL.filter((name) => wanted.has(name))
  }

  static normalizeDir(dir) {
    if (dir === null || dir === undefined) return ""
    const clean = dir
      .split(sep)
      .join("/")
      .replace(/^\.\/+/, "")
      .replace(/\/+$/, "")
    if (clean === "" || clean === ".") return ""
    if (clean.startsWith("/") || clean.split("/").some((segment) => segment === "..")) {
      throw new Error(`--kits-dir must be a folder inside the project: ${dir}`)
    }
    return clean
  }

  static isWorkspace(root) {
    const yaml = join(root, "pnpm-workspace.yaml")
    const workspaceYaml =
      existsSync(yaml) && InstallStacks.listsPackages(readFileSync(yaml, "utf8"))
    const pkg = InstallStacks.readJson(join(root, "package.json"))
    return workspaceYaml || InstallStacks.declaresWorkspaces(pkg)
  }

  static layout(root, kitsDir) {
    const dir = InstallKits.normalizeDir(kitsDir)
    if (dir === "" && InstallKits.isWorkspace(root)) {
      throw new Error(
        "this is a workspace: pass --kits-dir <app or package folder> (for example apps/web or packages/core) to say where the kits go",
      )
    }
    const folder = join(root, dir)
    if (!existsSync(folder)) throw new Error(`no such folder: ${dir}`)
    const pkg = InstallStacks.readJson(join(folder, "package.json"))
    const prefix = dir === "" ? "" : `${dir}/`
    if (InstallStacks.dependsOn(pkg, "next") || InstallStacks.hasFile(folder, /^next\.config\./)) {
      const src = existsSync(join(folder, "src", "app")) && !existsSync(join(folder, "app"))
      const lib = `${prefix}${src ? "src/" : ""}lib`
      return {
        kind: "next",
        dir,
        shared: `${lib}/shared`,
        client: `${lib}/client`,
        resultImport: 'from "@/lib/shared/result"',
      }
    }
    if (InstallStacks.dependsOn(pkg, "vite") || InstallStacks.hasFile(folder, /^vite\.config\./)) {
      return {
        kind: "vite",
        dir,
        shared: `${prefix}src/shared`,
        client: `${prefix}src/client`,
        resultImport: 'from "@/shared/result"',
      }
    }
    return {
      kind: "library",
      dir,
      shared: `${prefix}src`,
      client: `${prefix}src`,
      resultImport: InstallKits.RESULT_IMPORT,
    }
  }

  static kitOf(file) {
    return file.startsWith("api/") ? "api-client" : "result"
  }

  static walk(dir) {
    const files = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) files.push(...InstallKits.walk(full))
      else if (entry.isFile()) files.push(full)
    }
    return files
  }

  static files(sourceDir) {
    return InstallKits.walk(sourceDir)
      .map((file) => relative(sourceDir, file).split(sep).join("/"))
      .filter((file) => file === "result.ts" || /^result\./.test(file) || file.startsWith("api/"))
      .sort()
  }

  static target(layout, file) {
    return InstallKits.kitOf(file) === "result"
      ? `${layout.shared}/${file}`
      : `${layout.client}/${file}`
  }

  static rewrite(layout, file, text) {
    if (InstallKits.kitOf(file) !== "api-client") return text
    return text.split(InstallKits.RESULT_IMPORT).join(layout.resultImport)
  }

  static usesAxios(root, layout) {
    return [join(root, layout.dir, "package.json"), join(root, "package.json")].some((file) =>
      InstallStacks.dependsOn(InstallStacks.readJson(file), "axios"),
    )
  }

  static sources(sourceDir, kits, layout, { axios }) {
    const sources = new Map()
    for (const file of InstallKits.files(sourceDir)) {
      if (!kits.includes(InstallKits.kitOf(file))) continue
      if (!axios && InstallKits.AXIOS_FILE.test(file)) continue
      const text = readFileSync(join(sourceDir, file), "utf8")
      sources.set(InstallKits.target(layout, file), InstallKits.rewrite(layout, file, text))
    }
    return sources
  }

  static allowedPaths(sourceDir, layout) {
    return new Set(InstallKits.files(sourceDir).map((file) => InstallKits.target(layout, file)))
  }

  static missingDependencies(root, layout, kits) {
    if (kits.length === 0) return []
    const packages = [join(root, layout.dir, "package.json"), join(root, "package.json")].map(
      (file) => InstallStacks.readJson(file),
    )
    const has = (name) => packages.some((pkg) => InstallStacks.dependsOn(pkg, name))
    return has("zod") ? [] : ["zod"]
  }
}
