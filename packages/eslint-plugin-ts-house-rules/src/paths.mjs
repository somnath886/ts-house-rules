import path from "node:path"

export class HousePaths {
  static posix(filePath) {
    return filePath.split(path.sep).join("/")
  }

  static relative(filePath, root) {
    return HousePaths.posix(path.relative(root, path.resolve(root, filePath)))
  }

  static outside(rel) {
    return rel === ".." || rel.startsWith("../") || path.isAbsolute(rel)
  }

  static segments(value) {
    return String(value)
      .split("/")
      .filter((segment) => segment !== "" && segment !== ".")
  }

  static nameMatches(name, glob) {
    if (!glob.includes("*")) return name === glob
    const source = glob
      .split("*")
      .map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join("[^/]*")
    return new RegExp(`^${source}$`).test(name)
  }

  static prefixLength(segments, patterns, at = 0, index = 0) {
    if (index === patterns.length) return at
    const pattern = patterns[index]
    if (pattern === "**") {
      for (let next = at; next <= segments.length; next += 1) {
        const found = HousePaths.prefixLength(segments, patterns, next, index + 1)
        if (found >= 0) return found
      }
      return -1
    }
    if (at >= segments.length) return -1
    if (!HousePaths.nameMatches(segments[at], pattern)) return -1
    return HousePaths.prefixLength(segments, patterns, at + 1, index + 1)
  }

  static within(rel, pattern) {
    const found = HousePaths.prefixLength(HousePaths.segments(rel), HousePaths.segments(pattern))
    return found >= 0
  }

  static whole(segments, patterns, at = 0, index = 0) {
    if (index === patterns.length) return at === segments.length
    const pattern = patterns[index]
    if (pattern === "**") {
      for (let next = at; next <= segments.length; next += 1) {
        if (HousePaths.whole(segments, patterns, next, index + 1)) return true
      }
      return false
    }
    if (at >= segments.length) return false
    if (!HousePaths.nameMatches(segments[at], pattern)) return false
    return HousePaths.whole(segments, patterns, at + 1, index + 1)
  }

  static matches(rel, pattern) {
    return HousePaths.whole(HousePaths.segments(rel), HousePaths.segments(pattern))
  }
}
