import path from "node:path"
import { HouseExports } from "./exports.mjs"

export class HouseModuleKind {
  static PASCAL = /^[A-Z][A-Za-z0-9]*$/

  static JSX_EXTENSIONS = new Set([".tsx", ".jsx"])

  static componentExports(program) {
    return HouseExports.of(program)
      .filter((entry) => !entry.typeOnly && entry.name !== null)
      .map((entry) => (entry.name === "default" ? (entry.local ?? "default") : entry.name))
      .filter((name) => HouseModuleKind.PASCAL.test(name))
  }

  static isComponentModule(fileName, program) {
    if (!HouseModuleKind.JSX_EXTENSIONS.has(path.extname(fileName))) return false
    if (HouseModuleKind.componentExports(program).length > 0) return true
    return HouseExports.of(program).some((entry) => entry.name === "default")
  }

  static isPureReexport(program) {
    return program.body.every((statement) => {
      if (statement.type === "ImportDeclaration") return true
      if (statement.type === "ExportAllDeclaration") return true
      if (statement.type === "ExportDefaultDeclaration") {
        return statement.declaration.type === "Identifier"
      }
      if (statement.type === "ExportNamedDeclaration") return statement.declaration === null
      return false
    })
  }
}
