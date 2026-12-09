import fs from "node:fs"

export class HouseBaseline {
  static FILE = "house-baseline.json"

  static COMMENT_COUNT = /^comment (.+) x(\d+)$/

  static COMMENT_LINE = /^comment (.+):(\d+)$/

  static read(file) {
    if (!fs.existsSync(file)) return []
    const value = JSON.parse(fs.readFileSync(file, "utf8"))
    if (!Array.isArray(value) || value.some((line) => typeof line !== "string")) {
      throw new TypeError(`${file}: a baseline is a JSON array of strings`)
    }
    return value
  }

  static split(lines) {
    const plain = []
    const comments = new Map()
    const add = (file, count, at) => {
      const entry = comments.get(file) ?? { count: 0, lines: [] }
      entry.count += count
      if (at !== null) entry.lines.push(at)
      comments.set(file, entry)
    }
    for (const line of lines) {
      const counted = HouseBaseline.COMMENT_COUNT.exec(line)
      const single = counted ? null : HouseBaseline.COMMENT_LINE.exec(line)
      if (counted) add(counted[1], Number(counted[2]), null)
      else if (single) add(single[1], 1, Number(single[2]))
      else plain.push(line)
    }
    return { plain: [...new Set(plain)], comments }
  }

  static entry(file, count) {
    return `comment ${file} x${count}`
  }

  static order(left, right) {
    const a = HouseBaseline.COMMENT_LINE.exec(left)
    const b = HouseBaseline.COMMENT_LINE.exec(right)
    if (a && b && a[1] === b[1]) return Number(a[2]) - Number(b[2])
    if (left === right) return 0
    return left < right ? -1 : 1
  }

  static compare(actual, baseline) {
    const now = HouseBaseline.split(actual)
    const known = HouseBaseline.split(baseline)
    const added = now.plain.filter((line) => !known.plain.includes(line))
    const fixed = known.plain.filter((line) => !now.plain.includes(line))
    for (const [file, { count, lines }] of now.comments) {
      const allowed = known.comments.get(file)?.count ?? 0
      if (count <= allowed) continue
      if (allowed === 0) {
        added.push(...lines.map((line) => `comment ${file}:${line}`))
      } else {
        const sorted = [...lines].sort((a, b) => a - b)
        const where = sorted.length > 0 ? `lines ${sorted.join(", ")}; ` : ""
        added.push(`${HouseBaseline.entry(file, count)} (${where}the baseline allows ${allowed})`)
      }
    }
    for (const [file, { count: allowed }] of known.comments) {
      const count = now.comments.get(file)?.count ?? 0
      if (count < allowed) fixed.push(`${HouseBaseline.entry(file, allowed)} (now ${count})`)
    }
    return { added: added.sort(HouseBaseline.order), fixed: fixed.sort() }
  }

  static next(actual, baseline, allowGrow) {
    const now = HouseBaseline.split(actual)
    const known = HouseBaseline.split(baseline)
    const plain = allowGrow ? now.plain : known.plain.filter((line) => now.plain.includes(line))
    const counts = []
    for (const [file, { count }] of now.comments) {
      const kept = allowGrow ? count : Math.min(count, known.comments.get(file)?.count ?? 0)
      if (kept > 0) counts.push(HouseBaseline.entry(file, kept))
    }
    return [...plain, ...counts].sort()
  }

  static write(file, lines) {
    fs.writeFileSync(file, `${JSON.stringify(lines, null, 2)}\n`)
  }
}
