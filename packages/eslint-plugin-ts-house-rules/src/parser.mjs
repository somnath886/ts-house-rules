import path from "node:path"
import { Linter } from "eslint"

export class HouseParser {
  static TS_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts"])

  static FILES = ["**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"]

  static async typescriptParser() {
    try {
      const module = await import("typescript-eslint")
      return (module.default ?? module).parser ?? null
    } catch {
      return null
    }
  }

  static async create() {
    const parser = await HouseParser.typescriptParser()
    return (text, filePath) => HouseParser.parse(text, filePath, parser)
  }

  static config(filePath, parser, capture) {
    const ext = path.extname(filePath)
    return [
      {
        files: HouseParser.FILES,
        languageOptions: {
          sourceType: ext === ".cjs" || ext === ".cts" ? "commonjs" : "module",
          ...(parser ? { parser } : {}),
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { capture: { rules: { program: capture } } },
        rules: { "capture/program": "error" },
      },
    ]
  }

  static parse(text, filePath, parser = null) {
    if (!parser && HouseParser.TS_EXTENSIONS.has(path.extname(filePath))) {
      throw new Error(`typescript-eslint is required to parse ${filePath}`)
    }
    let program = null
    const capture = {
      create(context) {
        return {
          Program(node) {
            program = node
            program.comments = context.sourceCode.getAllComments()
          },
        }
      },
    }
    const linter = new Linter({ configType: "flat", cwd: path.dirname(filePath) })
    const messages = linter.verify(text, HouseParser.config(filePath, parser, capture), filePath)
    const fatal = messages.find((message) => message.fatal)
    if (fatal || !program) throw new Error(fatal ? fatal.message : `cannot parse ${filePath}`)
    return program
  }
}
