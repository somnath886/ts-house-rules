import { execFileSync } from "node:child_process"

export class InstallGitignore {
  static DIR = ".claude"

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
}
