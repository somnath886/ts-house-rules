import fs from "node:fs"

export class HouseBaseline {
  static FILE = "house-baseline.json"

  static read(file) {
    if (!fs.existsSync(file)) return []
    const value = JSON.parse(fs.readFileSync(file, "utf8"))
    if (!Array.isArray(value) || value.some((line) => typeof line !== "string")) {
      throw new TypeError(`${file}: a baseline is a JSON array of strings`)
    }
    return value
  }

  static compare(actual, baseline) {
    const known = new Set(baseline)
    const now = new Set(actual)
    return {
      added: actual.filter((line) => !known.has(line)),
      fixed: baseline.filter((line) => !now.has(line)),
    }
  }

  static next(actual, baseline, allowGrow) {
    if (allowGrow) return [...new Set(actual)].sort()
    const now = new Set(actual)
    return baseline.filter((line) => now.has(line)).sort()
  }

  static write(file, lines) {
    fs.writeFileSync(file, `${JSON.stringify(lines, null, 2)}\n`)
  }
}
