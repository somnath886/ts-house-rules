import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export class InstallToolIgnores {
  static FLAT_CONFIGS = [
    "eslint.config.js",
    "eslint.config.mjs",
    "eslint.config.cjs",
    "eslint.config.ts",
    "eslint.config.mts",
    "eslint.config.cts",
  ]

  static LEGACY_CONFIGS = [
    ".eslintrc",
    ".eslintrc.js",
    ".eslintrc.cjs",
    ".eslintrc.json",
    ".eslintrc.yaml",
    ".eslintrc.yml",
  ]

  static PRETTIER_CONFIGS = [
    ".prettierrc",
    ".prettierrc.json",
    ".prettierrc.json5",
    ".prettierrc.yaml",
    ".prettierrc.yml",
    ".prettierrc.toml",
    ".prettierrc.js",
    ".prettierrc.mjs",
    ".prettierrc.cjs",
    ".prettierrc.ts",
    "prettier.config.js",
    "prettier.config.mjs",
    "prettier.config.cjs",
    "prettier.config.ts",
  ]

  static QUOTED = /["'`](?:\*\*\/)?\/?\.claude(?:\/(?:\*\*?)?)?["'`]/

  static LINE = /^\s*(?:\*\*\/)?\/?\.claude(?:\/(?:\*\*?)?)?\s*$/m

  static text(root, file) {
    const path = join(root, file)
    if (!existsSync(path)) return null
    try {
      return readFileSync(path, "utf8")
    } catch {
      return null
    }
  }

  static first(root, files) {
    for (const file of files) {
      const text = InstallToolIgnores.text(root, file)
      if (text !== null) return { file, text }
    }
    return null
  }

  static packageJson(root) {
    const text = InstallToolIgnores.text(root, "package.json")
    if (text === null) return null
    try {
      const data = JSON.parse(text)
      return data !== null && typeof data === "object" ? data : null
    } catch {
      return null
    }
  }

  static depends(pkg, name) {
    if (pkg === null) return false
    return [pkg.dependencies, pkg.devDependencies].some(
      (deps) => deps !== null && typeof deps === "object" && name in deps,
    )
  }

  static eslint(root, pkg) {
    const flat = InstallToolIgnores.first(root, InstallToolIgnores.FLAT_CONFIGS)
    if (flat !== null) {
      if (InstallToolIgnores.QUOTED.test(flat.text)) return null
      return `${flat.file}: add ".claude/**" to its ignores, for example globalIgnores([".claude/**"])`
    }
    const legacy = InstallToolIgnores.first(root, InstallToolIgnores.LEGACY_CONFIGS)
    if (legacy === null && (pkg === null || pkg.eslintConfig === undefined)) return null
    const ignore = InstallToolIgnores.text(root, ".eslintignore")
    if (ignore !== null && InstallToolIgnores.LINE.test(ignore)) return null
    const listed = Array.isArray(pkg?.eslintIgnore) ? pkg.eslintIgnore : []
    if (listed.some((entry) => InstallToolIgnores.LINE.test(String(entry)))) return null
    return ".eslintignore: add the line .claude/"
  }

  static prettier(root, pkg) {
    const used =
      InstallToolIgnores.depends(pkg, "prettier") ||
      (pkg !== null && pkg.prettier !== undefined) ||
      InstallToolIgnores.first(root, InstallToolIgnores.PRETTIER_CONFIGS) !== null
    if (!used) return null
    const ignore = InstallToolIgnores.text(root, ".prettierignore")
    if (ignore !== null && InstallToolIgnores.LINE.test(ignore)) return null
    return ".prettierignore: add the line .claude/"
  }

  static advice(root) {
    const pkg = InstallToolIgnores.packageJson(root)
    return [InstallToolIgnores.eslint(root, pkg), InstallToolIgnores.prettier(root, pkg)].filter(
      (line) => line !== null,
    )
  }
}
