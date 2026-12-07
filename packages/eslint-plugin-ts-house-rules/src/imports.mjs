import path from "node:path"

export class HouseImports {
  static MOCKS = new Set(["mock", "doMock", "unmock"])

  static MOCK_OBJECTS = new Set(["vi", "jest"])

  static RELATIVE = /^\.\.?(?:\/|$)/

  static target(specifier, importerRel, aliases) {
    if (typeof specifier !== "string") return null
    const prefixes = Object.keys(aliases).sort((a, b) => b.length - a.length)
    const alias = prefixes.find((prefix) => specifier.startsWith(prefix))
    if (alias !== undefined) {
      const joined = `${aliases[alias]}/${specifier.slice(alias.length)}`
      return path.posix.normalize(joined.replace(/^\/+/, "")).replace(/\/$/, "")
    }
    if (!HouseImports.RELATIVE.test(specifier)) return null
    return path.posix.normalize(path.posix.join(path.posix.dirname(importerRel), specifier))
  }

  static callSource(node) {
    const callee = node.callee
    if (!callee) return null
    if (callee.type === "Identifier" && callee.name === "require") return node.arguments[0] ?? null
    if (callee.type !== "MemberExpression" || callee.object.type !== "Identifier") return null
    if (!HouseImports.MOCK_OBJECTS.has(callee.object.name)) return null
    if (callee.property.type !== "Identifier") return null
    if (!HouseImports.MOCKS.has(callee.property.name)) return null
    return node.arguments[0] ?? null
  }

  static literal(source) {
    if (!source || source.type !== "Literal" || typeof source.value !== "string") return null
    return source.value
  }

  static visitors(check) {
    const visit = (node, source) => {
      const specifier = HouseImports.literal(source)
      if (specifier !== null) check(node, specifier)
    }
    return {
      ImportDeclaration: (node) => visit(node, node.source),
      ExportNamedDeclaration: (node) => visit(node, node.source),
      ExportAllDeclaration: (node) => visit(node, node.source),
      ImportExpression: (node) => visit(node, node.source),
      CallExpression: (node) => visit(node, HouseImports.callSource(node)),
    }
  }
}
