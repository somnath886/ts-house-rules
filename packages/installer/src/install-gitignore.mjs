import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { InstallLink } from "./install-link.mjs"

export class InstallGitignore {
  static DIR = ".claude"

  static FILE = ".gitignore"

  static REPLACEMENT = "/.claude/*"

  static WHOLE_DIR = new Set([".claude", "**/.claude"])

  static check(root, paths) {
    if (paths.length === 0) return []
    let output
    try {
      output = execFileSync(
        "git",
        ["-c", "core.fsmonitor=false", "check-ignore", "--no-index", "-v", "-z", "--stdin"],
        {
          cwd: root,
          encoding: "utf8",
          input: paths.map((path) => `${path}\0`).join(""),
          env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
          stdio: ["pipe", "pipe", "ignore"],
          timeout: 10000,
        },
      )
    } catch (error) {
      return error !== null && typeof error === "object" && error.status === 1 ? [] : null
    }
    return InstallGitignore.parse(output)
  }

  static parse(output) {
    const fields = output.split("\0")
    const ignored = []
    for (let i = 0; i + 3 < fields.length; i += 4) {
      const [source, line, pattern, path] = fields.slice(i, i + 4)
      if (pattern.startsWith("!")) continue
      ignored.push({ path, source, line: Number(line), pattern })
    }
    return ignored
  }

  static wholeDir(pattern) {
    const bare = pattern.replace(/^\//, "").replace(/\/$/, "")
    return InstallGitignore.WHOLE_DIR.has(bare)
  }

  static negation(path) {
    const rel = path.slice(InstallGitignore.DIR.length + 1)
    const [first, ...rest] = rel.split("/")
    return rest.length > 0
      ? `!/${InstallGitignore.DIR}/${first}/`
      : `!/${InstallGitignore.DIR}/${first}`
  }

  static advice(ignored) {
    if (ignored.length === 0) return []
    const lines = []
    const replace = [
      ...new Set(
        ignored
          .filter((entry) => InstallGitignore.wholeDir(entry.pattern))
          .map((entry) => `${entry.source}:${entry.line}: ${entry.pattern}`),
      ),
    ]
    for (const rule of replace) {
      lines.push(`first replace the rule ${rule} with /${InstallGitignore.DIR}/*`)
    }
    const negations = [...new Set(ignored.map((entry) => InstallGitignore.negation(entry.path)))]
    lines.push("then add to .gitignore:", ...negations.map((negation) => `  ${negation}`))
    return lines
  }

  static plan(text, ignored) {
    const eol = text.includes("\r\n") ? "\r\n" : "\n"
    const lines = text.length === 0 ? [] : text.replace(/\r?\n$/, "").split(eol)
    const rules = new Map()
    for (const entry of ignored) {
      if (InstallGitignore.wholeDir(entry.pattern)) {
        rules.set(`${entry.source}:${entry.line}: ${entry.pattern}`, entry)
      }
    }
    const replaced = []
    const manual = []
    for (const [rule, entry] of rules) {
      const line = lines[entry.line - 1]
      const ours = entry.source === InstallGitignore.FILE && line !== undefined
      if (ours && line.trim() === entry.pattern) {
        lines[entry.line - 1] = InstallGitignore.REPLACEMENT
        replaced.push(rule)
      } else manual.push(rule)
    }
    const present = new Set(lines.map((line) => line.trim()))
    const negations = [...new Set(ignored.map((entry) => InstallGitignore.negation(entry.path)))]
    const added = negations.filter((negation) => !present.has(negation))
    const all = [...lines, ...added]
    const changed = replaced.length > 0 || added.length > 0
    return {
      text: changed ? all.map((line) => `${line}${eol}`).join("") : text,
      replaced,
      added,
      manual,
    }
  }

  static refuseLink(root) {
    InstallLink.refuse(
      join(root, InstallGitignore.FILE),
      InstallGitignore.FILE,
      "edit it by hand, or rerun without --apply-ignores",
    )
  }

  static changes(root, ignored) {
    const file = join(root, InstallGitignore.FILE)
    const text = existsSync(file) ? readFileSync(file, "utf8") : ""
    return InstallGitignore.plan(text, ignored).text !== text
  }

  static apply(root, ignored) {
    const file = join(root, InstallGitignore.FILE)
    const text = existsSync(file) ? readFileSync(file, "utf8") : ""
    const plan = InstallGitignore.plan(text, ignored)
    if (plan.text !== text) {
      InstallGitignore.refuseLink(root)
      writeFileSync(file, plan.text)
    }
    return plan
  }
}
