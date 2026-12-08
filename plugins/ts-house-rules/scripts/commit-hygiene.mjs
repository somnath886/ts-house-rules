import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, realpathSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export class CommitHygiene {
  static DEFAULT_BLOCKED = ["mocks/**", "**/*.har"]

  static CONFIG_FILE = "house.config.mjs"

  static ENV_EXAMPLES = new Set([
    ".env.example",
    ".env.sample",
    ".env.template",
    ".env.dist",
    ".env.defaults",
  ])

  static VALUE_FLAGS = new Set(["m", "F", "C", "c", "t"])

  static ATTACHED_FLAGS = new Set(["u", "S"])

  static GIT_SAFETY = ["--no-pager", "-c", "core.fsmonitor=false"]

  static stripHeredocs(command) {
    const lines = command.split("\n")
    const kept = []
    let delimiter = null
    for (const line of lines) {
      if (delimiter !== null) {
        if (line.trim() === delimiter) delimiter = null
        continue
      }
      kept.push(line)
      const match = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/.exec(line)
      if (match) delimiter = match[2]
    }
    return kept.join("\n")
  }

  static splitSegments(command) {
    const text = CommitHygiene.stripHeredocs(command)
    const segments = []
    let current = ""
    let quote = null
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i]
      if (quote === "'") {
        if (char === "'") quote = null
        current += char
        continue
      }
      if (char === "\\" && i + 1 < text.length) {
        current += char + text[i + 1]
        i += 1
        continue
      }
      if (quote === '"') {
        if (char === '"') quote = null
        current += char
        continue
      }
      if (char === "'" || char === '"') {
        quote = char
        current += char
        continue
      }
      if (char === "&" || char === "|" || char === ";" || char === "\n") {
        if (text[i + 1] === char && char !== ";" && char !== "\n") i += 1
        segments.push(current)
        current = ""
        continue
      }
      current += char
    }
    segments.push(current)
    return segments.map((segment) => segment.trim()).filter((segment) => segment.length > 0)
  }

  static tokenize(segment) {
    const tokens = []
    let current = ""
    let started = false
    let quote = null
    for (let i = 0; i < segment.length; i += 1) {
      const char = segment[i]
      if (quote !== null) {
        if (char === quote) quote = null
        else if (char === "\\" && quote === '"' && i + 1 < segment.length) {
          current += segment[i + 1]
          i += 1
        } else current += char
        continue
      }
      if (char === "'" || char === '"') {
        quote = char
        started = true
        continue
      }
      if (char === "\\" && i + 1 < segment.length) {
        current += segment[i + 1]
        started = true
        i += 1
        continue
      }
      if (/\s/.test(char)) {
        if (started) tokens.push(current)
        current = ""
        started = false
        continue
      }
      current += char
      started = true
    }
    if (started) tokens.push(current)
    return tokens
  }

  static gitInvocation(tokens) {
    let i = 0
    while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i += 1
    if (tokens[i] === "command" || tokens[i] === "exec") i += 1
    const program = tokens[i]
    if (program === undefined || path.basename(program) !== "git") return null
    i += 1
    const dirs = []
    while (i < tokens.length && tokens[i].startsWith("-")) {
      const option = tokens[i]
      if (option === "-C") {
        if (tokens[i + 1] !== undefined) dirs.push(tokens[i + 1])
        i += 2
      } else if (option === "-c" || option === "--git-dir" || option === "--work-tree") {
        i += 2
      } else {
        i += 1
      }
    }
    const sub = tokens[i]
    if (sub === undefined) return null
    return { dirs, sub, args: tokens.slice(i + 1) }
  }

  static isBlanketAdd(args) {
    let pathspecs = false
    for (const arg of args) {
      if (pathspecs || !arg.startsWith("-")) {
        if (arg === "." || arg === "./" || arg === ":/" || arg === ":/.") return true
        continue
      }
      if (arg === "--") {
        pathspecs = true
        continue
      }
      if (arg === "--all" || arg === "-A") return true
      if (!arg.startsWith("--") && arg.slice(1).includes("A")) return true
    }
    return false
  }

  static commitsAll(args) {
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]
      if (arg === "--") return false
      if (arg === "--all") return true
      if (arg.startsWith("--") || !arg.startsWith("-")) continue
      const flags = arg.slice(1)
      for (let j = 0; j < flags.length; j += 1) {
        const flag = flags[j]
        if (flag === "a") return true
        if (CommitHygiene.ATTACHED_FLAGS.has(flag)) break
        if (CommitHygiene.VALUE_FLAGS.has(flag)) {
          if (j === flags.length - 1) i += 1
          break
        }
      }
    }
    return false
  }

  static runGit(args, cwd) {
    try {
      return execFileSync("git", [...CommitHygiene.GIT_SAFETY, ...args], {
        cwd,
        encoding: "utf8",
        env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 10000,
        maxBuffer: 32 * 1024 * 1024,
      })
    } catch {
      return null
    }
  }

  static nameList(output) {
    if (output === null) return []
    return output.split("\0").filter((name) => name.length > 0)
  }

  static secretReason(file, readStaged) {
    const base = path.posix.basename(file)
    const lower = base.toLowerCase()
    if (
      lower === ".env" ||
      lower === ".envrc" ||
      (lower.startsWith(".env.") && !CommitHygiene.ENV_EXAMPLES.has(lower))
    ) {
      return "environment file"
    }
    if (lower.endsWith(".pem")) return "PEM key or certificate"
    if (lower.endsWith(".key")) return "key file"
    if (/^credentials.*\.json$/.test(lower)) return "credentials file"
    if (/^id_(rsa|dsa|ecdsa|ed25519)/.test(lower) && !lower.endsWith(".pub")) {
      return "SSH private key"
    }
    if (lower === ".npmrc") {
      const content = readStaged(file)
      if (content !== null && /(_authToken|_auth|_password)\s*=/.test(content)) {
        return ".npmrc with a registry token"
      }
    }
    return null
  }

  static globToRegExp(glob) {
    let source = ""
    let i = 0
    while (i < glob.length) {
      const char = glob[i]
      if (char === "*" && glob[i + 1] === "*") {
        const slashAfter = glob[i + 2] === "/"
        source += slashAfter ? "(?:.*/)?" : ".*"
        i += slashAfter ? 3 : 2
        continue
      }
      if (char === "*") source += "[^/]*"
      else if (char === "?") source += "[^/]"
      else if (char === "{") {
        const end = glob.indexOf("}", i)
        if (end === -1) source += "\\{"
        else {
          const options = glob.slice(i + 1, end).split(",")
          source += `(?:${options.map((option) => CommitHygiene.escapeRegExp(option)).join("|")})`
          i = end
        }
      } else source += CommitHygiene.escapeRegExp(char)
      i += 1
    }
    return new RegExp(`^${source}$`)
  }

  static escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
  }

  static blockedGlobs(root) {
    const file = path.join(root, CommitHygiene.CONFIG_FILE)
    if (!existsSync(file)) return CommitHygiene.DEFAULT_BLOCKED
    let text
    try {
      text = readFileSync(file, "utf8")
    } catch {
      return CommitHygiene.DEFAULT_BLOCKED
    }
    const section = text.indexOf("commitHygiene")
    if (section === -1) return CommitHygiene.DEFAULT_BLOCKED
    const match = /blocked\s*:\s*\[([\s\S]*?)\]/.exec(text.slice(section))
    if (!match) return CommitHygiene.DEFAULT_BLOCKED
    const globs = []
    for (const literal of match[1].matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)) globs.push(literal[2])
    return globs
  }

  static realpath(dir) {
    try {
      return realpathSync(dir)
    } catch {
      return null
    }
  }

  static toplevel(cwd) {
    const root = CommitHygiene.runGit(["rev-parse", "--show-toplevel"], cwd)
    return root === null ? null : CommitHygiene.realpath(root.trim())
  }

  static stagedNames(top) {
    const head = CommitHygiene.runGit(["rev-parse", "--verify", "-q", "HEAD"], top)
    const args =
      head === null
        ? ["ls-files", "-z"]
        : ["diff-index", "--cached", "--name-only", "-z", "--diff-filter=ACMR", "HEAD"]
    return CommitHygiene.nameList(CommitHygiene.runGit(args, top))
  }

  static stagedFindings(cwd, includeTracked, projectTop = null) {
    const top = CommitHygiene.toplevel(cwd)
    if (top === null) return null
    const staged = CommitHygiene.stagedNames(top)
    const tracked =
      includeTracked && projectTop !== null && top === projectTop
        ? CommitHygiene.nameList(
            CommitHygiene.runGit(["diff", "--name-only", "-z", "--diff-filter=ACMR"], top),
          )
        : []
    const files = [...new Set([...staged, ...tracked])]
    const readStaged = (file) => CommitHygiene.runGit(["cat-file", "blob", `:${file}`], top)
    const secrets = []
    const data = []
    const globs = CommitHygiene.blockedGlobs(top).map((glob) => ({
      glob,
      pattern: CommitHygiene.globToRegExp(glob),
    }))
    for (const file of files) {
      const reason = CommitHygiene.secretReason(file, readStaged)
      if (reason !== null) {
        secrets.push(`${file} (${reason})`)
        continue
      }
      const hit = globs.find(({ pattern }) => pattern.test(file))
      if (hit) data.push(`${file} (matches ${hit.glob})`)
    }
    return { secrets, data }
  }

  static addMessage() {
    return [
      "Blanket staging refused by ts-house-rules commit hygiene (git add -A / . / --all).",
      "Stage the paths you mean by name (git add <path> ...), then review",
      "`git diff --cached --name-only` before committing.",
    ].join("\n")
  }

  static commitMessage(findings) {
    const lines = ["Commit refused by ts-house-rules commit hygiene."]
    if (findings.secrets.length > 0) {
      lines.push("Staged files that look like secrets:")
      for (const entry of findings.secrets) lines.push(`  - ${entry}`)
    }
    if (findings.data.length > 0) {
      lines.push(`Staged files matching commitHygiene.blocked (${CommitHygiene.CONFIG_FILE}):`)
      for (const entry of findings.data) lines.push(`  - ${entry}`)
    }
    lines.push(
      "Unstage them (git restore --staged <path>) and add them to .gitignore if they must never be committed.",
      `If a match is wrong, rename the file or change commitHygiene.blocked in ${CommitHygiene.CONFIG_FILE}; ask the user first.`,
    )
    return lines.join("\n")
  }

  static check(command, startCwd, projectDir = startCwd) {
    let cwd = startCwd
    let projectTop
    const ownTop = () => {
      if (projectTop === undefined) projectTop = CommitHygiene.toplevel(projectDir)
      return projectTop
    }
    for (const segment of CommitHygiene.splitSegments(command)) {
      const tokens = CommitHygiene.tokenize(segment)
      if (tokens[0] === "cd" || tokens[0] === "pushd") {
        const target = tokens[1]
        if (target === undefined || target === "~") cwd = os.homedir()
        else if (target !== "-") cwd = path.resolve(cwd, target.replace(/^~(?=\/)/, os.homedir()))
        continue
      }
      const git = CommitHygiene.gitInvocation(tokens)
      if (git === null) continue
      const dir = git.dirs.reduce((base, next) => path.resolve(base, next), cwd)
      if (git.sub === "add" && CommitHygiene.isBlanketAdd(git.args)) {
        return { deny: true, reason: CommitHygiene.addMessage() }
      }
      if (git.sub === "commit") {
        const all = CommitHygiene.commitsAll(git.args)
        const findings = CommitHygiene.stagedFindings(dir, all, all ? ownTop() : null)
        if (findings !== null && (findings.secrets.length > 0 || findings.data.length > 0)) {
          return { deny: true, reason: CommitHygiene.commitMessage(findings) }
        }
      }
    }
    return { deny: false }
  }

  static decide(raw, fallbackCwd) {
    let input
    try {
      input = JSON.parse(raw)
    } catch {
      return { deny: false }
    }
    if (input === null || typeof input !== "object" || input.tool_name !== "Bash") {
      return { deny: false }
    }
    const command = input.tool_input?.command
    if (typeof command !== "string" || !/\bgit\b/.test(command)) return { deny: false }
    const cwd = typeof input.cwd === "string" && input.cwd.length > 0 ? input.cwd : fallbackCwd
    const project = process.env.CLAUDE_PROJECT_DIR
    return CommitHygiene.check(command, cwd, project && project.length > 0 ? project : cwd)
  }

  static async main() {
    const chunks = []
    for await (const chunk of process.stdin) chunks.push(chunk)
    let result
    try {
      result = CommitHygiene.decide(Buffer.concat(chunks).toString("utf8"), process.cwd())
    } catch {
      result = { deny: false }
    }
    if (result.deny) {
      process.stderr.write(`${result.reason}\n`)
      process.exit(2)
    }
    process.exit(0)
  }

  static isEntry(argv1, moduleUrl) {
    if (!argv1) return false
    const script = CommitHygiene.realpath(path.resolve(argv1))
    return script !== null && script === CommitHygiene.realpath(fileURLToPath(moduleUrl))
  }
}

if (CommitHygiene.isEntry(process.argv[1], import.meta.url)) {
  await CommitHygiene.main()
}
