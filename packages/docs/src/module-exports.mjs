export class ModuleExports {
  static TYPE_DECLARATIONS = new Set(["TSTypeAliasDeclaration", "TSInterfaceDeclaration"])

  static FUNCTION_VALUES = new Set(["ArrowFunctionExpression", "FunctionExpression"])

  static patternNames(pattern) {
    if (!pattern) return []
    switch (pattern.type) {
      case "Identifier":
        return [pattern.name]
      case "ObjectPattern":
        return pattern.properties.flatMap((property) =>
          ModuleExports.patternNames(
            property.type === "RestElement" ? property.argument : property.value,
          ),
        )
      case "ArrayPattern":
        return pattern.elements.flatMap((element) => ModuleExports.patternNames(element))
      case "RestElement":
        return ModuleExports.patternNames(pattern.argument)
      case "AssignmentPattern":
        return ModuleExports.patternNames(pattern.left)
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
        ModuleExports.patternNames(declarator.id).map((name) => ({
          name,
          local: name,
          typeOnly: declaration.declare === true,
        })),
      )
    }
    const name = declaration.id && declaration.id.type === "Identifier" ? declaration.id.name : null
    if (!name) return []
    const typeOnly =
      ModuleExports.TYPE_DECLARATIONS.has(declaration.type) || declaration.declare === true
    return [{ name, local: name, typeOnly }]
  }

  static of(program) {
    return program.body.flatMap((node) => {
      if (node.type === "ExportNamedDeclaration") {
        if (node.declaration) {
          return ModuleExports.declared(node.declaration).map((entry) => ({
            ...entry,
            typeOnly: entry.typeOnly || node.exportKind === "type",
          }))
        }
        return node.specifiers.map((specifier) => ({
          name: ModuleExports.specifierName(specifier.exported),
          local: node.source ? null : ModuleExports.specifierName(specifier.local),
          typeOnly: node.exportKind === "type" || specifier.exportKind === "type",
        }))
      }
      if (node.type === "ExportDefaultDeclaration") {
        const declaration = node.declaration
        if (declaration.type === "Identifier")
          return [{ name: declaration.name, local: declaration.name, typeOnly: false }]
        if (declaration.id && declaration.id.type === "Identifier") {
          return [
            {
              name: declaration.id.name,
              local: declaration.id.name,
              typeOnly: ModuleExports.TYPE_DECLARATIONS.has(declaration.type),
            },
          ]
        }
        return [{ name: "default", local: null, typeOnly: false }]
      }
      if (node.type === "ExportAllDeclaration") {
        return [
          {
            name: node.exported ? ModuleExports.specifierName(node.exported) : null,
            local: null,
            typeOnly: node.exportKind === "type",
          },
        ]
      }
      return []
    })
  }

  static typeOnly(program) {
    const entries = ModuleExports.of(program)
    return entries.length > 0 && entries.every((entry) => entry.typeOnly)
  }

  static classNamed(program, name) {
    for (const node of program.body) {
      const candidate =
        node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration"
          ? node.declaration
          : node
      if (!candidate) continue
      if (candidate.type === "ClassDeclaration" && candidate.id && candidate.id.name === name) {
        return candidate
      }
      if (candidate.type !== "VariableDeclaration") continue
      const declarator = candidate.declarations.find(
        (entry) =>
          entry.id.type === "Identifier" &&
          entry.id.name === name &&
          entry.init &&
          entry.init.type === "ClassExpression",
      )
      if (declarator) return declarator.init
    }
    return null
  }

  static memberName(member) {
    if (member.key.type === "PrivateIdentifier") return null
    if (!member.computed && member.key.type === "Identifier") return member.key.name
    if (member.key.type === "Literal") return String(member.key.value)
    return null
  }

  static isMethod(member) {
    if (member.type === "MethodDefinition" || member.type === "TSAbstractMethodDefinition")
      return member.kind !== "constructor"
    return (
      member.type === "PropertyDefinition" &&
      member.value !== null &&
      member.value !== undefined &&
      ModuleExports.FUNCTION_VALUES.has(member.value.type)
    )
  }

  static publicMethods(classNode) {
    const names = classNode.body.body
      .filter(
        (member) =>
          ModuleExports.isMethod(member) &&
          member.accessibility !== "private" &&
          member.accessibility !== "protected",
      )
      .map((member) => ModuleExports.memberName(member))
      .filter((name) => name !== null)
    return [...new Set(names)]
  }

  static classes(program) {
    return ModuleExports.of(program)
      .filter((entry) => entry.local && !entry.typeOnly)
      .map((entry) => ({
        name: entry.name,
        node: ModuleExports.classNamed(program, entry.local),
      }))
      .filter((entry) => entry.node !== null)
  }
}
