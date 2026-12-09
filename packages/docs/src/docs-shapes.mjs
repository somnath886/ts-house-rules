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
  static UTILITIES = new Set(["Pick", "Omit"])
  static COMPONENT_WRAPPERS = new Set(["memo", "forwardRef"])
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

  static calleeName(callee) {
    if (callee.type === "Identifier") return callee.name
    const member =
      callee.type === "MemberExpression" &&
      !callee.computed &&
      callee.property.type === "Identifier"
    return member ? callee.property.name : null
  }

  static wrapped(init, declared = new Map(), seen = new Set()) {
    const call = init ? DocsShapes.bare(init) : null
    if (!call || call.type !== "CallExpression") return null
    const inner = call.arguments[0]
    if (!inner) return null
    if (DocsShapes.FUNCTIONS.has(inner.type)) return inner
    if (!DocsShapes.COMPONENT_WRAPPERS.has(DocsShapes.calleeName(call.callee))) return null
    if (inner.type === "CallExpression") return DocsShapes.wrapped(inner, declared, seen)
    if (inner.type !== "Identifier" || seen.has(inner.name)) return null
    const next = new Set([...seen, inner.name])
    for (const entry of declared.get(inner.name) ?? []) {
      const found = DocsShapes.callable(entry) ?? DocsShapes.wrapped(entry.init, declared, next)
      if (found) return found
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

  static both(left, right) {
    if (left === false || right === false) return false
    if (left === null || right === null) return null
    return true
  }

  static literalKeys(type) {
    const parts = type.type === "TSUnionType" ? type.types : [type]
    const keys = []
    for (const part of parts) {
      const literal = part.type === "TSLiteralType" ? part.literal : null
      if (!literal || literal.type !== "Literal" || typeof literal.value !== "string") return null
      keys.push(literal.value)
    }
    return keys
  }

  static objectKeys(type, declared = new Map(), seen = new Set()) {
    if (!type) return null
    if (type.type === "TSTypeLiteral") return { keys: DocsShapes.keysOf(type.members), open: false }
    if (type.type === "TSIntersectionType") return DocsShapes.intersection(type, declared, seen)
    if (type.type !== "TSTypeReference" || type.typeName.type !== "Identifier") return null
    const name = type.typeName.name
    const args = type.typeArguments ? type.typeArguments.params : []
    if (DocsShapes.WRAPPERS.has(name)) {
      return args[0] ? DocsShapes.objectKeys(args[0], declared, seen) : null
    }
    if (DocsShapes.UTILITIES.has(name)) return DocsShapes.utility(name, args, declared, seen)
    return DocsShapes.reference(name, declared, seen)
  }

  static intersection(type, declared, seen) {
    const parts = type.types.map((part) => DocsShapes.objectKeys(part, declared, seen))
    if (parts.every((part) => part === null)) return null
    const keys = new Map()
    for (const part of parts) {
      if (!part) continue
      for (const [name, optional] of part.keys) {
        keys.set(name, keys.has(name) ? DocsShapes.both(keys.get(name), optional) : optional)
      }
    }
    return { keys, open: parts.some((part) => part === null || part.open) }
  }

  static utility(name, args, declared, seen) {
    const [target, picked] = args
    const names = picked ? DocsShapes.literalKeys(picked) : null
    if (!names) return null
    const base = target ? DocsShapes.objectKeys(target, declared, seen) : null
    if (name === "Pick") {
      const optional = (key) => (base && base.keys.has(key) ? base.keys.get(key) : null)
      return { keys: new Map(names.map((key) => [key, optional(key)])), open: false }
    }
    if (!base) return null
    const keys = new Map([...base.keys].filter(([key]) => !names.includes(key)))
    return { keys, open: base.open }
  }

  static reference(name, declared, seen) {
    if (seen.has(name)) return null
    const local = (declared.get(name) ?? []).find(
      (entry) =>
        entry.node.type === "TSInterfaceDeclaration" ||
        entry.node.type === "TSTypeAliasDeclaration",
    )
    if (!local) return null
    return DocsShapes.typeKeys(local.node, declared, new Set([...seen, name]))
  }

  static typeKeys(node, declared = new Map(), seen = new Set()) {
    if (node.type === "TSInterfaceDeclaration") {
      return { keys: DocsShapes.keysOf(node.body.body), open: false }
    }
    if (node.type === "TSTypeAliasDeclaration") {
      return DocsShapes.objectKeys(node.typeAnnotation, declared, seen)
    }
    if (node.type !== "TSEnumDeclaration") return null
    const members = node.body?.members ?? node.members ?? []
    const keys = new Map(
      members.map((member) => [
        member.id.type === "Identifier" ? member.id.name : String(member.id.value),
        false,
      ]),
    )
    return { keys, open: false }
  }

  static props(fn, declared) {
    const first = fn.params[0]
    if (!first) return []
    const target = first.type === "AssignmentPattern" ? first.left : first
    const annotation = target.typeAnnotation ? target.typeAnnotation.typeAnnotation : null
    const fallback = DocsShapes.paramNames([DocsShapes.param(first)])
    const resolved = DocsShapes.objectKeys(annotation, declared)
    if (!resolved) return fallback
    const keys = [...resolved.keys.keys()]
    return [...new Set(resolved.open ? [...keys, ...fallback] : keys)]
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
      const resolved = DocsShapes.typeKeys(types[0].node, declared)
      const keys = resolved ? resolved.keys : null
      return { name, kind: "type", keys, open: resolved ? resolved.open : false }
    }
    if (!values.length) return { name, kind: "other" }
    const { node, init } = values[0]
    if (node.type === "ClassDeclaration" || (init && init.type === "ClassExpression")) {
      return { name, kind: "class", members: DocsShapes.members(init ?? node, true) }
    }
    const component = jsx && DocsShapes.PASCAL.test(name)
    const callables = values.map((item) => DocsShapes.callable(item)).filter(Boolean)
    const inner = callables.length || !component ? null : DocsShapes.wrapped(init, declared)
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
