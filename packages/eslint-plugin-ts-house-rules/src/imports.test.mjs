import tseslint from "typescript-eslint"
import { describe, expect, it } from "vitest"
import { HouseImports } from "./imports.mjs"

const parse = (code) =>
  tseslint.parser.parseForESLint(code, {
    sourceType: "module",
    ecmaVersion: "latest",
    range: true,
    loc: true,
  }).ast

describe("HouseImports", () => {
  it("resolves aliases and relative specifiers to root-relative paths", () => {
    const aliases = { "@/": "", "~lib/": "src/lib" }
    expect(HouseImports.target("@/app/_parts/Card", "components/x.ts", aliases)).toBe(
      "app/_parts/Card",
    )
    expect(HouseImports.target("~lib/server/db", "src/a.ts", aliases)).toBe("src/lib/server/db")
    expect(HouseImports.target("@/x", "a.ts", { "@/": "src/" })).toBe("src/x")
    expect(HouseImports.target("./b", "src/lib/a.ts", {})).toBe("src/lib/b")
    expect(HouseImports.target("../b", "src/lib/a.ts", {})).toBe("src/b")
    expect(HouseImports.target("..", "src/lib/a.ts", {})).toBe("src")
    expect(HouseImports.target(".", "src/lib/a.ts", {})).toBe("src/lib")
    expect(HouseImports.target("react", "src/a.ts", aliases)).toBeNull()
    expect(HouseImports.target(".hidden", "src/a.ts", {})).toBeNull()
    expect(HouseImports.target(null, "src/a.ts", {})).toBeNull()
  })

  it("finds the source of require and vi or jest mock calls only", () => {
    const calls = parse(
      "require('./a')\nvi.mock('./b')\njest.doMock('./c')\nvi.fn('./d')\nother.mock('./e')\nvi['mock']('./f')\nfoo('./g');\n(0)()",
    ).body.map((statement) => statement.expression)
    expect(calls.map((call) => HouseImports.callSource(call)?.value ?? null)).toEqual([
      "./a",
      "./b",
      "./c",
      null,
      null,
      null,
      null,
      null,
    ])
    expect(HouseImports.callSource({ callee: null })).toBeNull()
    expect(
      HouseImports.callSource({ callee: { type: "Identifier", name: "require" }, arguments: [] }),
    ).toBeNull()
  })

  it("reads only string literal sources", () => {
    expect(HouseImports.literal({ type: "Literal", value: "./a" })).toBe("./a")
    expect(HouseImports.literal({ type: "Literal", value: 1 })).toBeNull()
    expect(HouseImports.literal({ type: "TemplateLiteral" })).toBeNull()
    expect(HouseImports.literal(null)).toBeNull()
  })

  it("builds visitors that report every import form", () => {
    const seen = []
    const visitors = HouseImports.visitors((node, specifier) => seen.push(specifier))
    const program = parse(
      "import a from './a'\nexport { b } from './b'\nexport * from './c'\nexport const d = 1\nimport(`./e`)\nimport('./f')\nvi.mock('./g')",
    )
    for (const statement of program.body) {
      const node = statement.type === "ExpressionStatement" ? statement.expression : statement
      visitors[node.type]?.(node)
    }
    expect(seen).toEqual(["./a", "./b", "./c", "./f", "./g"])
  })
})
