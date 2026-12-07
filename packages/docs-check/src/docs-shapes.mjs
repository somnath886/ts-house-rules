import { ModuleExports } from "./module-exports.mjs"
import { DocsExports } from "./docs-exports.mjs"

export class DocsShapes {
  static PASCAL = /^[A-Z][A-Za-z0-9]*$/
  static JSX = /\.[jt]sx$/
  static FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"])
  static OBJECTS = new Set(["object", "strictObject", "looseObject"])
  static SAME_KEYS = new Set([
    "strict",
    "passthrough",
    "strip",
    "readonly",
    "refine",
    "superRefine",
    "check",
    "describe",
    "meta",
    "brand",
    "catchall",
    "optional",
    "nullable",
    "nullish",
    "default",
  ])
  static WRAPPERS = new Set(["Readonly", "Partial", "Required"])
  static TYPES = new Set([
    "TSInterfaceDeclaration",
    "TSTypeAliasDeclaration",
    "TSEnumDeclaration",
    "TSModuleDeclaration",
  ])

  static unwrap(node) {
    if (node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration") {
      return node.declaration
    }
    return node
  }

  static declarations(program) {
    const found = new Map()
    const add = (name, node, init = null) => {
      if (!found.has(name)) found.set(name, [])
      found.get(name).push({ node, init })
    }
    for (const statement of program.body) {
      const node = DocsShapes.unwrap(statement)
      if (!node) continue
      if (node.type === "VariableDeclaration") {
        for (const declarator of node.declarations) {
          for (const name of ModuleExports.patternNames(declarator.id)) {
            add(name, declarator, declarator.id.type === "Identifier" ? declarator.init : null)
          }
        }
      } else if (node.id && node.id.type === "Identifier") add(node.id.name, node)
    }
    return found
  }

  static root(node) {
    let current = node
    while (current) {
      if (current.type === "CallExpression") current = current.callee
      else if (current.type === "MemberExpression") current = current.object
      else if (current.type === "TSAsExpression" || current.type === "TSSatisfiesExpression")
        current = current.expression
      else break
    }
    return current && current.type === "Identifier" ? current.name : null
  }

  static bare(node) {
    let current = node
    while (
      current &&
      (current.type === "TSAsExpression" || current.type === "TSSatisfiesExpression")
    )
      current = current.expression
    return current
  }

  static isSchema(name, init) {
    if (!init || DocsShapes.bare(init).type !== "CallExpression") return false
    return DocsShapes.root(init) === "z" || name.endsWith("Schema")
  }

  static schemaKeys(init) {
    let current = DocsShapes.bare(init)
    while (
      current &&
      current.type === "CallExpression" &&
      current.callee.type === "MemberExpression"
    ) {
      const method = current.callee.property.name
      const target = current.callee.object
      if (DocsShapes.OBJECTS.has(method) && target.type === "Identifier" && target.name === "z") {
        const shape = current.arguments[0]
        if (!shape || shape.type !== "ObjectExpression") return null
        const keys = []
        for (const property of shape.properties) {
          if (property.type !== "Property" || property.computed) return null
          keys.push(
            property.key.type === "Identifier" ? property.key.name : String(property.key.value),
          )
        }
        return new Set(keys)
      }
      if (!DocsShapes.SAME_KEYS.has(method)) return null
      current = target
    }
    return null
  }

  static param(node) {
    switch (node.type) {
      case "TSParameterProperty":
        return DocsShapes.param(node.parameter)
      case "Identifier":
        return {
          name: node.name.replace(/^_(?=[A-Za-z])/, ""),
          keys: null,
          optional: node.optional === true,
          rest: false,
        }
      case "AssignmentPattern":
        return { ...DocsShapes.param(node.left), optional: true }
      case "RestElement":
        return { ...DocsShapes.param(node.argument), rest: true, optional: false }
      case "ObjectPattern":
        return {
          name: null,
          keys: node.properties
            .map((property) =>
              property.type === "RestElement"
                ? ModuleExports.patternNames(property.argument)[0]
                : property.key.type === "Identifier"
                  ? property.key.name
                  : String(property.key.value),
            )
            .sort(),
          optional: node.optional === true,
          rest: false,
        }
      default:
        return {
          name: null,
          keys: ModuleExports.patternNames(node),
          optional: node.optional === true,
          rest: false,
        }
    }
  }

  static params(fn) {
    return (fn.params ?? [])
      .filter((param) => !(param.type === "Identifier" && param.name === "this"))
      .map((param) => DocsShapes.param(param))
  }

  static render(params) {
    return `(${params
      .map((param) => {
        const name = param.name ?? `{ ${param.keys.join(", ")} }`
        return `${param.rest ? "..." : ""}${name}${param.optional ? "?" : ""}`
      })
      .join(", ")})`
  }

  static paramNames(params) {
    return params.flatMap((param) => (param.name ? [param.name] : param.keys))
  }

  static signatures(callables) {
    const bodiless = callables.filter((fn) => !fn.body)
    const chosen = bodiless.length && bodiless.length < callables.length ? bodiless : callables
    return chosen.map((fn) => DocsShapes.params(fn))
  }

  static callable(entry) {
    const { node, init } = entry
    if (node.type === "FunctionDeclaration" || node.type === "TSDeclareFunction") return node
    if (init && DocsShapes.FUNCTIONS.has(init.type)) return init
    if (node.type === "VariableDeclarator" && node.id.typeAnnotation) {
      const type = node.id.typeAnnotation.typeAnnotation
      if (type.type === "TSFunctionType") return type
    }
    return null
  }

  static wrapped(init) {
    if (!init || init.type !== "CallExpression") return null
    const inner = init.arguments[0]
    return inner && DocsShapes.FUNCTIONS.has(inner.type) ? inner : null
  }

  static literal(type) {
    if (!type) return null
    if (type.type === "TSTypeLiteral") return type.members
    if (
      type.type === "TSTypeReference" &&
      type.typeName.type === "Identifier" &&
      DocsShapes.WRAPPERS.has(type.typeName.name) &&
      type.typeArguments
    ) {
      return DocsShapes.literal(type.typeArguments.params[0])
    }
    return null
  }

  static keysOf(members) {
    const keys = new Map()
    for (const member of members) {
      if (member.type !== "TSPropertySignature" && member.type !== "TSMethodSignature") continue
      if (member.computed) continue
      const name = member.key.type === "Identifier" ? member.key.name : String(member.key.value)
      keys.set(name, keys.get(name) === true || member.optional === true)
    }
    return keys
  }

  static typeKeys(node) {
    if (node.type === "TSInterfaceDeclaration") return DocsShapes.keysOf(node.body.body)
    if (node.type === "TSTypeAliasDeclaration") {
      const members = DocsShapes.literal(node.typeAnnotation)
      return members ? DocsShapes.keysOf(members) : null
    }
    if (node.type === "TSEnumDeclaration") {
      const members = node.body?.members ?? node.members ?? []
      return new Map(
        members.map((member) => [
          member.id.type === "Identifier" ? member.id.name : String(member.id.value),
          false,
        ]),
      )
    }
    return null
  }

  static propKeys(type, declared) {
    if (!type) return null
    if (type.type === "TSIntersectionType") {
      const parts = type.types.map((part) => DocsShapes.propKeys(part, declared))
      if (parts.some((part) => part === null)) return null
      return parts.flat()
    }
    const members = DocsShapes.literal(type)
    if (members) return [...DocsShapes.keysOf(members).keys()]
    if (type.type === "TSTypeReference" && type.typeName.type === "Identifier") {
      const local = (declared.get(type.typeName.name) ?? []).find(
        (entry) =>
          entry.node.type === "TSInterfaceDeclaration" ||
          entry.node.type === "TSTypeAliasDeclaration",
      )
      if (local) {
        const keys = DocsShapes.typeKeys(local.node)
        return keys ? [...keys.keys()] : null
      }
    }
    return null
  }

  static props(fn, declared) {
    const first = fn.params[0]
    if (!first) return []
    const target = first.type === "AssignmentPattern" ? first.left : first
    const annotation = target.typeAnnotation ? target.typeAnnotation.typeAnnotation : null
    const keys = DocsShapes.propKeys(annotation, declared)
    if (keys) return [...new Set(keys)]
    return DocsShapes.paramNames([DocsShapes.param(first)])
  }

  static isMethod(member) {
    return ModuleExports.isMethod(member)
  }

  static memberParams(member) {
    if (member.type === "MethodDefinition" || member.type === "TSAbstractMethodDefinition") {
      return member.value
    }
    const type = member.typeAnnotation ? member.typeAnnotation.typeAnnotation : null
    if (type) return type.type === "TSFunctionType" ? type : null
    return member.value && DocsShapes.FUNCTIONS.has(member.value.type) ? member.value : null
  }

  static members(classNode, source) {
    const members = new Map()
    const add = (name, method, callable) => {
      const entry = members.get(name) ?? { name, method, callables: [] }
      if (method) entry.method = true
      if (callable) entry.callables.push(callable)
      members.set(name, entry)
    }
    for (const member of classNode.body.body) {
      if (!member.key || member.accessibility === "private" || member.accessibility === "protected")
        continue
      const name = ModuleExports.memberName(member)
      if (name === null) continue
      if (member.kind === "constructor") {
        for (const param of member.value.params) {
          if (
            param.type === "TSParameterProperty" &&
            param.accessibility !== "private" &&
            param.accessibility !== "protected"
          ) {
            add(DocsShapes.param(param).name, false, null)
          }
        }
        if (member.value.params.length) add("constructor", true, member.value)
        continue
      }
      if (member.kind === "get" || member.kind === "set") {
        add(name, false, null)
        continue
      }
      const callable = source
        ? DocsShapes.isMethod(member)
          ? DocsShapes.memberParams(member)
          : null
        : DocsShapes.memberParams(member)
      add(name, callable !== null, callable)
    }
    for (const entry of members.values()) entry.signatures = DocsShapes.signatures(entry.callables)
    return members
  }

  static of(program, file) {
    const declared = DocsShapes.declarations(program)
    const jsx = DocsShapes.JSX.test(file)
    return ModuleExports.of(program)
      .filter((entry) => entry.name !== null && entry.name !== "default")
      .map((entry) => DocsShapes.shape(entry, declared, jsx))
  }

  static shape(entry, declared, jsx) {
    const name = entry.name
    const found = entry.local ? (declared.get(entry.local) ?? []) : []
    const types = found.filter((item) => DocsShapes.TYPES.has(item.node.type))
    const values = found.filter((item) => !DocsShapes.TYPES.has(item.node.type))
    if (types.length && (entry.typeOnly || !values.length)) {
      return { name, kind: "type", keys: DocsShapes.typeKeys(types[0].node) }
    }
    if (!values.length) return { name, kind: "other" }
    const { node, init } = values[0]
    if (node.type === "ClassDeclaration" || (init && init.type === "ClassExpression")) {
      return { name, kind: "class", members: DocsShapes.members(init ?? node, true) }
    }
    const component = jsx && DocsShapes.PASCAL.test(name)
    const callables = values.map((item) => DocsShapes.callable(item)).filter(Boolean)
    const inner = callables.length || !component ? null : DocsShapes.wrapped(init)
    if (inner) callables.push(inner)
    if (callables.length) {
      const signatures = DocsShapes.signatures(callables)
      return component
        ? { name, kind: "component", signatures, props: DocsShapes.props(callables[0], declared) }
        : { name, kind: "function", signatures }
    }
    if (node.type !== "VariableDeclarator") return { name, kind: "other" }
    if (DocsShapes.isSchema(name, init)) {
      return { name, kind: "schema", keys: DocsShapes.schemaKeys(init) }
    }
    return { name, kind: "const" }
  }

  static block(code, parser) {
    try {
      return { program: DocsExports.parse(code, "block.ts", parser) }
    } catch (failure) {
      const ambient = code.replace(
        /^(\s*)(?=(?:abstract\s+)?class\s|function\s|const\s|let\s)/gm,
        "$1declare ",
      )
      for (const [text, file] of [
        [ambient, "block.ts"],
        [code, "block.tsx"],
      ]) {
        try {
          return { program: DocsExports.parse(text, file, parser) }
        } catch {
          continue
        }
      }
      return { error: failure instanceof Error ? failure.message : String(failure) }
    }
  }
}
