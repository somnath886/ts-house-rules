import { posix } from "node:path"
import { DocsSections } from "./docs-sections.mjs"
import { DocsShapes } from "./docs-shapes.mjs"

export class DocsFormat {
  static RULES = [
    "constants",
    "description",
    "codeblock",
    "codeblock-unparsed",
    "signature",
    "params",
  ]
  static SECTIONED = new Set(["class", "function", "component", "type", "schema"])
  static BARRELS = ["index"]

  static isBarrel(source, barrels = DocsFormat.BARRELS) {
    const name = posix.basename(source)
    return barrels.includes(name.slice(0, name.length - posix.extname(name).length))
  }

  static line(finding) {
    return `${finding.rule} ${finding.doc} ${finding.name}: ${finding.message}`
  }

  static list(names) {
    return names.map((name) => `\`${name}\``).join(", ")
  }

  static check({
    doc,
    source,
    markdown,
    program,
    parser,
    languages = DocsSections.LANGUAGES,
    barrels = DocsFormat.BARRELS,
  }) {
    if (DocsFormat.isBarrel(source, barrels)) return []
    const findings = []
    const report = (rule, name, message) => findings.push({ rule, doc, name, message })
    const shapes = DocsShapes.of(program, source)
    const declared = DocsShapes.declarations(program)
    const sections = DocsSections.parse(markdown)
    DocsFormat.constants(shapes, sections, report, languages)
    const byName = new Map()
    const members = new Map()
    for (const section of sections) {
      if (!section.name) continue
      const dot = section.name.indexOf(".")
      if (dot === -1) {
        if (!byName.has(section.name)) byName.set(section.name, section)
        continue
      }
      const owner = section.name.slice(0, dot)
      if (!members.has(owner)) members.set(owner, [])
      members.get(owner).push({ member: section.name.slice(dot + 1), section })
    }
    for (const shape of shapes) {
      if (!DocsFormat.SECTIONED.has(shape.kind)) continue
      const section = byName.get(shape.name)
      if (!section) continue
      const own = members.get(shape.name) ?? []
      DocsFormat.section(shape, section, own, parser, report, languages, declared)
    }
    return findings
  }

  static constants(shapes, sections, report, languages = DocsSections.LANGUAGES) {
    const consts = shapes.filter((shape) => shape.kind === "const").map((shape) => shape.name)
    const own = new Set(consts)
    const blocks = DocsSections.constants(sections)
    if (!consts.length) {
      if (blocks.length)
        report("constants", "Constants", "the source exports no const; remove `## Constants`")
      return
    }
    if (blocks.length > 1) report("constants", "Constants", "more than one `## Constants` section")
    const codes = blocks.flatMap((section) => DocsSections.codeBlocks(section, languages))
    if (blocks.length && codes.length !== 1) {
      report(
        "constants",
        "Constants",
        codes.length ? `${codes.length} code blocks; list every const in one` : "no code block",
      )
    }
    const declared = codes.flatMap((block) => DocsSections.declared(block.text))
    const named = new Set(declared)
    const headed = new Set(sections.map((section) => section.name).filter(Boolean))
    for (const name of consts) {
      if (headed.has(name)) {
        report("constants", name, "has its own heading; move it into the `## Constants` code block")
      } else if (!named.has(name)) {
        report("constants", name, "not declared in the `## Constants` code block")
      }
    }
    for (const name of new Set(declared)) {
      if (!own.has(name)) report("constants", name, "in `## Constants` but not an exported const")
    }
  }

  static section(
    shape,
    section,
    memberSections,
    parser,
    report,
    languages = DocsSections.LANGUAGES,
    declared = new Map(),
  ) {
    const at = DocsSections.declarationAt(section, languages)
    if (!DocsSections.hasProse(section, at)) {
      report("description", shape.name, "no description before the code block")
    }
    const after = [
      ...(at === -1 ? DocsSections.after(section, -1) : DocsSections.after(section, at)),
      ...memberSections.flatMap(({ section: own }) => DocsSections.after(own, -1)),
    ]
    if (at === -1) {
      report("codeblock", shape.name, "no code block with its declaration")
    } else {
      const { program, error } = DocsShapes.block(section.items[at].text, parser)
      if (error) report("codeblock-unparsed", shape.name, `the code block does not parse: ${error}`)
      else DocsFormat.signature(shape, program, report, declared)
    }
    DocsFormat.params(shape, after, memberSections, report)
  }

  static found(shape, program) {
    const declared = DocsShapes.declarations(program)
    if (shape.kind !== "schema") return declared.get(shape.name) ?? []
    const bare = shape.name.replace(/Schema$/, "")
    const named = [shape.name, bare]
      .flatMap((name) => declared.get(name) ?? [])
      .filter((entry) => DocsShapes.TYPES.has(entry.node.type))
    if (named.length) return named
    return [...declared.values()].flat().filter((entry) => DocsShapes.TYPES.has(entry.node.type))
  }

  static signature(shape, program, report, declared = new Map()) {
    const found = DocsFormat.found(shape, program)
    const known = new Map([...declared, ...DocsShapes.declarations(program)])
    if (!found.length) {
      const what = shape.kind === "schema" ? "declares no type for" : "does not declare"
      report("signature", shape.name, `the code block ${what} \`${shape.name}\``)
      return
    }
    if (shape.kind === "class") DocsFormat.classSignature(shape, found, report)
    else if (shape.kind === "function" || shape.kind === "component") {
      DocsFormat.functionSignature(shape.name, shape.signatures, found, report, known)
    } else DocsFormat.typeSignature(shape, found, report, known)
  }

  static classSignature(shape, found, report) {
    const entry = found.find(
      (item) =>
        item.node.type === "ClassDeclaration" ||
        (item.init && item.init.type === "ClassExpression"),
    )
    if (!entry) {
      report("signature", shape.name, `the code block does not declare \`class ${shape.name}\``)
      return
    }
    const written = DocsShapes.members(entry.init ?? entry.node, false)
    const missing = [...shape.members.keys()].filter((name) => !written.has(name))
    const extra = [...written.keys()].filter((name) => !shape.members.has(name))
    if (missing.length) {
      report(
        "signature",
        shape.name,
        `public members missing from the code block: ${DocsFormat.list(missing)}`,
      )
    }
    if (extra.length) {
      report(
        "signature",
        shape.name,
        `the code block names members the source has not publicly: ${DocsFormat.list(extra)}`,
      )
    }
    for (const [name, member] of shape.members) {
      if (!member.method || !written.has(name)) continue
      DocsFormat.compare(
        `${shape.name}.${name}`,
        member.signatures,
        written.get(name).signatures,
        report,
      )
    }
  }

  static functionSignature(name, signatures, found, report, declared = new Map()) {
    const callables = found
      .map((entry) => DocsShapes.callable(entry) ?? DocsShapes.wrapped(entry.init, declared))
      .filter(Boolean)
    if (!callables.length) {
      report("signature", name, `the code block does not declare \`${name}\` as a function`)
      return
    }
    DocsFormat.compare(name, signatures, DocsShapes.signatures(callables), report)
  }

  static compare(name, source, written, report) {
    const want = source.map((params) => DocsShapes.render(params)).sort()
    const have = written.map((params) => DocsShapes.render(params)).sort()
    if (want.join("|") === have.join("|")) return
    report(
      "signature",
      name,
      `parameters ${have.join(" | ") || "()"} in the doc, ${want.join(" | ")} in the source`,
    )
  }

  static typeSignature(shape, found, report, declared = new Map()) {
    if (!shape.keys) return
    const entry = found.find((item) => DocsShapes.TYPES.has(item.node.type))
    const resolved = entry ? DocsShapes.typeKeys(entry.node, declared) : null
    if (!resolved || (resolved.open && !shape.open)) {
      report("signature", shape.name, "the code block does not write out its properties")
      return
    }
    const written = resolved.keys
    const optional = shape.kind !== "schema"
    const mark = (keys, name) => (optional && keys.get(name) ? `${name}?` : name)
    const want =
      shape.kind === "schema" ? new Map([...shape.keys].map((key) => [key, false])) : shape.keys
    const missing = resolved.open ? [] : [...want.keys()].filter((name) => !written.has(name))
    const extra = shape.open ? [] : [...written.keys()].filter((name) => !want.has(name))
    const known = (keys, name) => keys.has(name) && keys.get(name) !== null
    const marks = optional
      ? [...want.keys()].filter(
          (name) =>
            known(want, name) && known(written, name) && want.get(name) !== written.get(name),
        )
      : []
    if (missing.length) {
      report(
        "signature",
        shape.name,
        `properties missing from the code block: ${DocsFormat.list(missing.map((name) => mark(want, name)))}`,
      )
    }
    if (extra.length) {
      report(
        "signature",
        shape.name,
        `the code block has properties the source has not: ${DocsFormat.list(extra)}`,
      )
    }
    for (const name of marks) {
      report(
        "signature",
        shape.name,
        `\`${mark(written, name)}\` in the doc, \`${mark(want, name)}\` in the source`,
      )
    }
  }

  static params(shape, after, memberSections, report) {
    if (shape.kind === "function" || shape.kind === "component") {
      const names =
        shape.kind === "component"
          ? shape.props
          : [...new Set(shape.signatures.flatMap((params) => DocsShapes.paramNames(params)))]
      for (const name of names) {
        if (!DocsSections.describes(after, name)) {
          report("params", shape.name, `\`${name}\` not described`)
        }
      }
      return
    }
    if (shape.kind !== "class") return
    const methods = [...shape.members.values()].filter((member) => member.method)
    const regions = DocsSections.regions(after, shape.name, [...shape.members.keys()])
    for (const { member, section } of memberSections) {
      regions.set(member, [...(regions.get(member) ?? []), ...DocsSections.after(section, -1)])
    }
    for (const member of methods) {
      const lines = regions.get(member.name) ?? after
      const names = new Set(member.signatures.flatMap((params) => DocsShapes.paramNames(params)))
      for (const name of names) {
        if (!DocsSections.describes(lines, name)) {
          report("params", `${shape.name}.${member.name}`, `\`${name}\` not described`)
        }
      }
    }
  }
}
