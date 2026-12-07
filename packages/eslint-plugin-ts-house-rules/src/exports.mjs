export class HouseExports {
  static TYPE_DECLARATIONS = new Set(["TSTypeAliasDeclaration", "TSInterfaceDeclaration"])

  static patternNames(pattern) {
    if (!pattern) return []
    switch (pattern.type) {
      case "Identifier":
        return [pattern.name]
      case "ObjectPattern":
        return pattern.properties.flatMap((property) =>
          HouseExports.patternNames(
            property.type === "RestElement" ? property.argument : property.value,
          ),
        )
      case "ArrayPattern":
        return pattern.elements.flatMap((element) => HouseExports.patternNames(element))
      case "RestElement":
        return HouseExports.patternNames(pattern.argument)
      case "AssignmentPattern":
        return HouseExports.patternNames(pattern.left)
      default:
        return []
    }
  }

  static specifierName(node) {
    if (!node) return null
    return node.type === "Identifier" ? node.name : String(node.value)
  }

  static declared(declaration) {
    if (declaration.type === "VariableDeclaration") {
      return declaration.declarations.flatMap((declarator) =>
        HouseExports.patternNames(declarator.id).map((name) => ({
          name,
          local: name,
          typeOnly: declaration.declare === true,
        })),
      )
    }
    const name = declaration.id && declaration.id.type === "Identifier" ? declaration.id.name : null
    if (!name) return []
    const typeOnly =
      HouseExports.TYPE_DECLARATIONS.has(declaration.type) || declaration.declare === true
    return [{ name, local: name, typeOnly }]
  }

  static fromDefault(declaration) {
    if (declaration.type === "Identifier") {
      return [{ name: declaration.name, local: declaration.name, typeOnly: false }]
    }
    if (declaration.id && declaration.id.type === "Identifier") {
      return [
        {
          name: declaration.id.name,
          local: declaration.id.name,
          typeOnly: HouseExports.TYPE_DECLARATIONS.has(declaration.type),
        },
      ]
    }
    return [{ name: "default", local: null, typeOnly: false }]
  }

  static of(program) {
    return program.body.flatMap((node) => {
      if (node.type === "ExportNamedDeclaration") {
        if (node.declaration) {
          return HouseExports.declared(node.declaration).map((entry) => ({
            ...entry,
            typeOnly: entry.typeOnly || node.exportKind === "type",
          }))
        }
        return node.specifiers.map((specifier) => ({
          name: HouseExports.specifierName(specifier.exported),
          local: node.source ? null : HouseExports.specifierName(specifier.local),
          typeOnly: node.exportKind === "type" || specifier.exportKind === "type",
        }))
      }
      if (node.type === "ExportDefaultDeclaration")
        return HouseExports.fromDefault(node.declaration)
      if (node.type === "ExportAllDeclaration") {
        return [
          {
            name: node.exported ? HouseExports.specifierName(node.exported) : null,
            local: null,
            typeOnly: node.exportKind === "type",
          },
        ]
      }
      return []
    })
  }

  static typeOnly(program) {
    const entries = HouseExports.of(program)
    return entries.length > 0 && entries.every((entry) => entry.typeOnly)
  }
}
