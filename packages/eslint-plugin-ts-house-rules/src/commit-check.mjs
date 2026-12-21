import { execFileSync } from "node:child_process"
import path from "node:path"

export class HouseCommitCheck {
  static KEYS = ["blocked", "allowed"]

  static DEFAULTS = { blocked: ["mocks/**", "**/*.har"], allowed: [] }

  static GIT_SAFETY = ["--no-pager", "-c", "core.fsmonitor=false"]

  static HOOK_ENV = ["GIT_DIR", "GIT_INDEX_FILE", "GIT_PREFIX"]

  static settings(value = {}) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new TypeError('house config: "commitHygiene" must be an object')
    }
    for (const [key, globs] of Object.entries(value)) {
      if (!HouseCommitCheck.KEYS.includes(key)) {
        throw new TypeError(`house config: unknown key "commitHygiene.${key}"`)
      }
      if (!Array.isArray(globs) || globs.some((glob) => typeof glob !== "string" || glob === "")) {
        throw new TypeError(`house config: "commitHygiene.${key}" is a list of globs`)
      }
    }
    return { ...HouseCommitCheck.DEFAULTS, ...value }
  }

  static git(args, cwd, env = process.env) {
    try {
      return execFileSync("git", [...HouseCommitCheck.GIT_SAFETY, ...args], {
        cwd,
        encoding: "utf8",
        env: { ...env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 256 * 1024 * 1024,
      })
    } catch (error) {
      const detail = String(error.stderr ?? "").trim() || error.message
      throw new Error(`git ${args[0]} failed: ${detail}`, { cause: error })
    }
  }

  static top(cwd, env = process.env) {
    const args = ["rev-parse", "--show-toplevel"]
    const line = (output) => output.replace(/\r?\n$/, "")
    if (env.GIT_WORK_TREE === undefined) {
      const own = { ...env }
      for (const name of HouseCommitCheck.HOOK_ENV) delete own[name]
      try {
        return line(HouseCommitCheck.git(args, cwd, own))
      } catch (error) {
        if (env.GIT_DIR === undefined) throw error
      }
    }
    return line(HouseCommitCheck.git(args, cwd, env))
  }

  static hasHead(top) {
    try {
      HouseCommitCheck.git(["rev-parse", "--verify", "-q", "HEAD"], top)
      return true
    } catch (error) {
      if (error.cause?.status === 1) return false
      throw error
    }
  }

  static files(top, all = false) {
    const args =
      all || !HouseCommitCheck.hasHead(top)
        ? ["ls-files", "-z"]
        : [
            "diff-index",
            "--cached",
            "--name-only",
            "--no-renames",
            "--ignore-submodules=none",
            "--diff-filter=d",
            "-z",
            "HEAD",
            "--",
          ]
    const names = HouseCommitCheck.git(args, top).split("\0")
    return [...new Set(names.filter((name) => name !== ""))]
  }

  static staged(top, file) {
    return HouseCommitCheck.git(["cat-file", "blob", `:0:${file}`], top)
  }

  static secretReason(file, read) {
    const name = path.posix.basename(file).toLowerCase()
    const sample = /\.(example|sample|template|dist|defaults)$/.test(name)
    const code = /\.(ts|tsx|js|jsx|mjs|cjs|md|mdx)$/.test(name)
    if (name === ".env" || name === ".envrc") return "environment file"
    if (name.startsWith(".env.") && !sample && !/\.(d\.ts|md|mdx)$/.test(name)) {
      return "environment file"
    }
    if (name.endsWith(".pem")) return "PEM key or certificate"
    if (/\.(key|p12|pfx)$/.test(name)) return "key file"
    if (/^credentials.*\.json$/.test(name) && !/\.(example|sample|template)\.json$/.test(name)) {
      return "credentials file"
    }
    if (name === ".netrc" || name === ".git-credentials") return "credentials file"
    if (/^id_(rsa|dsa|ecdsa|ed25519)/.test(name) && !name.endsWith(".pub") && !code) {
      return "SSH private key"
    }
    if (name === ".npmrc" && HouseCommitCheck.hasToken(read(file))) {
      return ".npmrc with a registry token"
    }
    return null
  }

  static hasToken(text) {
    const values = text.matchAll(/(?:_authToken|_auth|_password)[^\S\n]*=[^\S\n]*(.*)$/gm)
    return [...values].some(([, value]) => !/^["']?(\$\{[^}]+\})?["']?\s*$/.test(value))
  }

  static escape(text) {
    return text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")
  }

  static pattern(glob) {
    const source = glob.replace(/\*\*\/|\*\*|\*|\?|\{([^{}]*)\}|[^*?{]+|\{/g, (token, options) => {
      if (token === "**/") return "(?:.*/)?"
      if (token === "**") return ".*"
      if (token === "*") return "[^/]*"
      if (token === "?") return "[^/]"
      if (options === undefined) return HouseCommitCheck.escape(token)
      return `(?:${options.split(",").map(HouseCommitCheck.escape).join("|")})`
    })
    return new RegExp(`^${source}$`, "s")
  }

  static findings(files, settings, read) {
    const compile = (globs) =>
      globs.map((glob) => ({ glob, pattern: HouseCommitCheck.pattern(glob) }))
    const allowed = compile(settings.allowed)
    const blocked = compile(settings.blocked)
    const found = []
    for (const file of files) {
      if (allowed.some(({ pattern }) => pattern.test(file))) continue
      const secret = HouseCommitCheck.secretReason(file, read)
      const match = blocked.find(({ pattern }) => pattern.test(file))
      if (secret !== null) found.push({ file, reason: secret })
      else if (match) found.push({ file, reason: `matches commitHygiene.blocked: ${match.glob}` })
    }
    return found
  }
}
