import path from "node:path"
import { HousePaths } from "./paths.mjs"

export class HouseScope {
  static SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]

  static TEST_EXTENSIONS = HouseScope.SOURCE_EXTENSIONS.map((ext) => `.test${ext}`)

  static isTest(filePath) {
    return HouseScope.TEST_EXTENSIONS.some((ext) => filePath.endsWith(ext))
  }

  static isDeclaration(filePath) {
    return /\.d\.[mc]?ts$/.test(filePath)
  }

  static isSource(filePath) {
    if (HouseScope.isTest(filePath) || HouseScope.isDeclaration(filePath)) return false
    return HouseScope.SOURCE_EXTENSIONS.includes(path.extname(filePath))
  }

  static isCode(filePath) {
    return HouseScope.isSource(filePath) || HouseScope.isTest(filePath)
  }

  static baseName(filePath) {
    const name = path.basename(filePath)
    const testExt = HouseScope.TEST_EXTENSIONS.find((ext) => name.endsWith(ext))
    if (testExt) return name.slice(0, -testExt.length)
    return name.slice(0, name.length - path.extname(name).length)
  }

  static siblings(filePath, settings) {
    const dir = path.dirname(filePath)
    const base = HouseScope.baseName(filePath)
    return {
      doc: path.join(dir, `${base}.md`),
      tests: settings.testExtensions.map((ext) => path.join(dir, `${base}${ext}`)),
    }
  }

  static inTree(rel, settings) {
    if (HousePaths.outside(rel)) return false
    if (rel.split("/").some((segment) => settings.skipDirs.includes(segment))) return false
    return !settings.privateDirs.some((dir) => HousePaths.within(rel, dir))
  }

  static inRoots(rel, settings) {
    if (!HouseScope.inTree(rel, settings)) return false
    return settings.roots.some((dir) => HousePaths.within(rel, dir))
  }

  static inScope(filePath, root, settings) {
    if (!HouseScope.isCode(filePath)) return false
    return HouseScope.inRoots(HousePaths.relative(filePath, root), settings)
  }

  static inCommentRoots(rel, settings) {
    if (!HouseScope.inTree(rel, settings)) return false
    return settings.commentRoots.some((dir) => HousePaths.within(rel, dir))
  }

  static inCommentScope(filePath, root, settings) {
    if (!HouseScope.isCode(filePath)) return false
    return HouseScope.inCommentRoots(HousePaths.relative(filePath, root), settings)
  }

  static isTested(filePath, root, settings) {
    if (!HouseScope.inScope(filePath, root, settings)) return false
    const rel = HousePaths.relative(filePath, root)
    return settings.testedRoots.some((dir) => HousePaths.within(rel, dir))
  }
}
