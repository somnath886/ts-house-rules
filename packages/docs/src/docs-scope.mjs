import { posix } from "node:path"

export class DocsScope {
  static DECLARATION = /\.d\.[mc]?ts$/

  static within(rel, dir) {
    return dir === "" || rel === dir || rel.startsWith(`${dir}/`)
  }

  static testSuffix(file, config) {
    const name = posix.basename(file)
    for (const infix of config.testInfixes) {
      for (const ext of config.extensions) {
        if (name.endsWith(`${infix}${ext}`)) return `${infix}${ext}`
      }
    }
    return null
  }

  static isTest(file, config) {
    return DocsScope.testSuffix(file, config) !== null
  }

  static isSource(file, config) {
    if (DocsScope.isTest(file, config) || DocsScope.DECLARATION.test(file)) return false
    return config.extensions.includes(posix.extname(file))
  }

  static baseName(file, config) {
    const name = posix.basename(file)
    const suffix = DocsScope.testSuffix(file, config)
    if (suffix) return name.slice(0, -suffix.length)
    return name.slice(0, name.length - posix.extname(name).length)
  }

  static stem(file, config) {
    return posix.join(posix.dirname(file), DocsScope.baseName(file, config))
  }

  static glob(pattern) {
    const body = pattern
      .split(/(\*\*\/?|\*|\?)/)
      .map((part) => {
        if (part === "**/") return "(?:.*/)?"
        if (part === "**") return ".*"
        if (part === "*") return "[^/]*"
        if (part === "?") return "[^/]"
        return part.replace(/[.+^${}()|[\]\\]/g, "\\$&")
      })
      .join("")
    return new RegExp(`^${body}$`)
  }

  static ignored(rel, config) {
    return config.ignore.some((pattern) =>
      DocsScope.glob(pattern).test(pattern.includes("/") ? rel : posix.basename(rel)),
    )
  }

  static isPrivate(rel, config) {
    return config.privateDirs.some((dir) => dir !== "" && DocsScope.within(rel, dir))
  }

  static isGuide(rel, config) {
    return config.guides.some((dir) => DocsScope.within(rel, dir))
  }

  static needsDoc(rel, config) {
    return config.requireDocs.some((dir) => DocsScope.within(rel, dir))
  }

  static isStandalone(rel, config) {
    return config.standalone.includes(posix.basename(rel))
  }
}
