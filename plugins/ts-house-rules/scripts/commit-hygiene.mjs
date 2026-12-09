import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export class CommitHygiene {
  static MIN_NODE = 18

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

  static LONG_VALUE_FLAGS = [
    "--message",
    "--file",
    "--reuse-message",
    "--reedit-message",
    "--fixup",
    "--squash",
    "--author",
    "--date",
    "--template",
    "--cleanup",
    "--trailer",
    "--pathspec-from-file",
  ]

  static GIT_SAFETY = ["--no-pager", "-c", "core.fsmonitor=false"]

  static GIT_VALUE_OPTIONS = new Set([
    "-c",
    "--git-dir",
    "--work-tree",
    "--namespace",
    "--config-env",
    "--super-prefix",
    "--attr-source",
  ])

  static KEYWORDS = new Set([
    "if",
    "then",
    "else",
    "elif",
    "fi",
    "do",
    "done",
    "while",
    "until",
    "!",
    "{",
    "}",
    "esac",
    "coproc",
  ])

  static WRAPPERS = new Map([
    ["env", { values: ["-u", "--unset", "-C", "--chdir", "-S", "--split-string"], operands: 0 }],
    [
      "sudo",
      { values: ["-u", "-g", "-p", "-h", "-U", "-C", "-D", "-R", "-T", "-r", "-t"], operands: 0 },
    ],
    ["doas", { values: ["-u", "-C"], operands: 0 }],
    ["time", { values: ["-f", "-o"], operands: 0 }],
    ["command", { values: [], operands: 0 }],
    ["exec", { values: ["-a"], operands: 0 }],
    ["builtin", { values: [], operands: 0 }],
    ["nohup", { values: [], operands: 0 }],
    ["noglob", { values: [], operands: 0 }],
    ["nice", { values: ["-n", "--adjustment"], operands: 0 }],
    ["stdbuf", { values: ["-i", "-o", "-e"], operands: 0 }],
    ["timeout", { values: ["-s", "--signal", "-k", "--kill-after"], operands: 1 }],
    ["xargs", { values: ["-n", "-I", "-P", "-d", "-L", "-s", "-E", "-a"], operands: 0 }],
  ])

  static SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"])

  static STDIN_FILES = new Set(["/dev/stdin", "/dev/fd/0", "/proc/self/fd/0"])

  static STAGING = new Set(["add", "stage", "commit"])

  static ANSI_C = {
    a: "\x07",
    b: "\b",
    e: "\x1b",
    E: "\x1b",
    f: "\f",
    n: "\n",
    r: "\r",
    t: "\t",
    v: "\v",
  }

  static HERE =
    /^(\$PWD|\$\{PWD\}|\$\(\s*pwd\s*\)|`\s*pwd\s*`|~\+|\$\(\s*git\s+rev-parse\s+--show-toplevel\s*\)|`\s*git\s+rev-parse\s+--show-toplevel\s*`)((?:\/[^$`{}*?[\]~]*)?)$/

  static INERT = new Set([
    "cd",
    "pushd",
    "popd",
    "echo",
    "printf",
    "true",
    ":",
    "pwd",
    "ls",
    "test",
    "[",
    "[[",
    "export",
    "set",
    "unset",
    "cat",
    "head",
    "tail",
    "wc",
    "grep",
    "sort",
    "uniq",
    "sleep",
    "date",
    "which",
    "type",
    "for",
    "select",
    "case",
    "read",
    "local",
    "declare",
    "typeset",
    "return",
    "exit",
    "break",
    "continue",
    "wait",
    "shift",
    "false",
    "basename",
    "dirname",
    "realpath",
    "readlink",
    "stat",
    "file",
    "diff",
    "cmp",
    "cut",
    "tr",
    "rg",
    "jq",
    "seq",
    "whoami",
    "uname",
  ])

  static READ_ONLY = new Set([
    "status",
    "diff",
    "log",
    "show",
    "rev-parse",
    "rev-list",
    "ls-files",
    "describe",
    "blame",
    "shortlog",
    "fetch",
    "remote",
    "cat-file",
    "diff-index",
    "merge-base",
    "version",
  ])

  static nodeProblem(version) {
    const major = Number(String(version).split(".")[0])
    if (Number.isInteger(major) && major >= CommitHygiene.MIN_NODE) return null
    return (
      `ts-house-rules commit hygiene did not run: it needs Node ${CommitHygiene.MIN_NODE} or later ` +
      `and this is Node ${version}. Staged files were not checked.`
    )
  }

  static scan(command) {
    const state = { text: command, at: 0, steps: [], heredocs: [] }
    CommitHygiene.scanCommands(state, null)
    return state.steps
  }

  static blank() {
    return { text: "", dynamic: false, glob: false, tilde: false, quoted: false }
  }

  static scanCommands(state, closer) {
    const { text } = state
    let words = []
    let outputs = []
    let writes = false
    let input = null
    let feeder = null
    let word = null
    let redirect = null
    let depth = 0
    const begin = () => {
      if (word === null) word = CommitHygiene.blank()
      return word
    }
    const quote = () => {
      begin().quoted = true
      return word
    }
    const endWord = () => {
      if (word === null) return
      const done = word
      word = null
      if (redirect === null) {
        words.push(CommitHygiene.finishWord(done))
        return
      }
      if (redirect === "heredoc" || redirect === "tabdoc") {
        input = { text: "" }
        state.heredocs.push({
          delimiter: done.text,
          expands: !done.quoted,
          tabs: redirect === "tabdoc",
          input,
        })
      }
      if (redirect === "string") input = { text: `${done.text}\n` }
      if (redirect === "out" && (done.dynamic || done.text !== "/dev/null")) {
        writes = true
        outputs.push(CommitHygiene.finishWord(done))
      }
      if (redirect === "dup" && (done.dynamic || !/^[0-9]*-?$/.test(done.text))) writes = true
      redirect = null
    }
    const endCommand = () => {
      endWord()
      redirect = null
      const step =
        words.length === 0 ? null : { kind: "command", words, writes, outputs, input, feeder }
      input = null
      if (step === null) return null
      state.steps.push(step)
      words = []
      outputs = []
      writes = false
      feeder = null
      return step
    }
    while (state.at < text.length) {
      const char = text[state.at]
      const next = text[state.at + 1]
      if (char === "\\") {
        state.at += 2
        if (next !== undefined && next !== "\n") quote().text += next
      } else if (char === "'") {
        const end = text.indexOf("'", state.at + 1)
        const stop = end === -1 ? text.length : end
        quote().text += text.slice(state.at + 1, stop)
        state.at = stop + 1
      } else if (char === '"') {
        state.at += 1
        CommitHygiene.scanDouble(state, quote())
      } else if (char === "$") {
        CommitHygiene.scanDollar(state, begin(), false)
      } else if (char === "`") {
        state.at += 1
        if (closer === "`") {
          endCommand()
          return
        }
        CommitHygiene.scanNested(state, begin(), "`", state.at - 1)
      } else if (char === "\n") {
        endCommand()
        state.at += 1
        CommitHygiene.skipHeredocs(state)
      } else if (char === " " || char === "\t" || char === "\r") {
        endWord()
        state.at += 1
      } else if (char === "#" && word === null) {
        const end = text.indexOf("\n", state.at)
        state.at = end === -1 ? text.length : end
      } else if (char === "|" && next !== "|") {
        feeder = endCommand()
        state.at += next === "&" ? 2 : 1
      } else if (char === ";" || char === "|" || (char === "&" && next !== ">")) {
        endCommand()
        feeder = null
        state.at += char === "|" ? 2 : 1
      } else if (char === "(") {
        endCommand()
        state.steps.push({ kind: "open" })
        depth += 1
        state.at += 1
      } else if (char === ")") {
        endCommand()
        state.at += 1
        if (depth === 0 && closer === ")") return
        if (depth > 0) {
          depth -= 1
          state.steps.push({ kind: "close" })
        }
      } else if (char === "<" || char === ">" || char === "&") {
        if (word !== null && !/^[0-9]+$/.test(word.text)) endWord()
        word = null
        if (char !== "&" && next === "(") {
          state.at += 2
          CommitHygiene.scanNested(state, begin(), ")", state.at - 2)
        } else redirect = CommitHygiene.scanRedirect(state)
      } else if (char === "{" || char === "}") {
        const alone = word === null && (next === undefined || /\s|;/.test(next))
        begin().text += char
        if (!alone && char === "{") word.dynamic = true
        state.at += 1
      } else if (char === "*" || char === "?" || char === "[") {
        begin().text += char
        word.glob = true
        state.at += 1
      } else {
        if (char === "~" && word === null) begin().tilde = true
        begin().text += char
        state.at += 1
      }
    }
    endCommand()
  }

  static scanRedirect(state) {
    const { text } = state
    if (text[state.at] === "&") state.at += 1
    const first = text[state.at]
    state.at += 1
    if (first === "<" && text[state.at] === "<") {
      state.at += 1
      if (text[state.at] === "<") {
        state.at += 1
        return "string"
      }
      if (text[state.at] !== "-") return "heredoc"
      state.at += 1
      return "tabdoc"
    }
    if (text[state.at] === "&") {
      state.at += 1
      return first === ">" ? "dup" : "in"
    }
    if (text[state.at] === ">" || (first === ">" && text[state.at] === "|")) {
      state.at += 1
      return "out"
    }
    return first === ">" ? "out" : "in"
  }

  static scanNested(state, word, closer, start) {
    state.steps.push({ kind: "open" })
    CommitHygiene.scanCommands(state, closer)
    state.steps.push({ kind: "close" })
    word.dynamic = true
    word.text += state.text.slice(start, state.at)
  }

  static scanDouble(state, word) {
    const { text } = state
    while (state.at < text.length) {
      const char = text[state.at]
      const next = text[state.at + 1]
      if (char === '"') {
        state.at += 1
        return
      }
      if (char === "\\" && next !== undefined) {
        if (next === "\n") word.text += ""
        else if ('$`"\\'.includes(next)) word.text += next
        else word.text += char + next
        state.at += 2
      } else if (char === "$") {
        CommitHygiene.scanDollar(state, word, true)
      } else if (char === "`") {
        state.at += 1
        CommitHygiene.scanNested(state, word, "`", state.at - 1)
      } else {
        word.text += char
        state.at += 1
      }
    }
  }

  static scanDollar(state, word, quoted) {
    const { text } = state
    const start = state.at
    const next = text[start + 1]
    if (next === "(" && text[start + 2] === "(") {
      state.at = start + 3
      if (!CommitHygiene.scanArithmetic(state)) {
        state.at = start + 2
        CommitHygiene.scanNested(state, word, ")", start)
        return
      }
    } else if (next === "(") {
      state.at = start + 2
      CommitHygiene.scanNested(state, word, ")", start)
      return
    } else if (next === "{") {
      state.at = start + 2
      CommitHygiene.scanBraced(state)
    } else if (!quoted && next === "'") {
      let end = start + 2
      while (end < text.length && text[end] !== "'") end += text[end] === "\\" ? 2 : 1
      word.quoted = true
      word.text += CommitHygiene.ansiC(text.slice(start + 2, end))
      state.at = end + 1
      return
    } else if (!quoted && next === '"') {
      state.at = start + 2
      word.quoted = true
      CommitHygiene.scanDouble(state, word)
      return
    } else if (next !== undefined && /[A-Za-z_]/.test(next)) {
      state.at = start + 2
      while (state.at < text.length && /[A-Za-z0-9_]/.test(text[state.at])) state.at += 1
    } else if (next !== undefined && /[0-9@*#?$!-]/.test(next)) {
      state.at = start + 2
    } else {
      word.text += "$"
      state.at = start + 1
      return
    }
    word.dynamic = true
    word.text += text.slice(start, state.at)
  }

  static scanInside(state) {
    const { text } = state
    const char = text[state.at]
    if (char === "\\") state.at += 2
    else if (char === "$") CommitHygiene.scanDollar(state, CommitHygiene.blank(), true)
    else if (char === "`") {
      state.at += 1
      CommitHygiene.scanNested(state, CommitHygiene.blank(), "`", state.at - 1)
    } else state.at += 1
  }

  static scanBraced(state) {
    const { text } = state
    while (state.at < text.length) {
      if (text[state.at] === "}") {
        state.at += 1
        return
      }
      CommitHygiene.scanInside(state)
    }
  }

  static scanArithmetic(state) {
    const { text } = state
    let depth = 0
    while (state.at < text.length) {
      const char = text[state.at]
      if (char === ")" && depth === 0) {
        if (text[state.at + 1] !== ")") return false
        state.at += 2
        return true
      }
      if (char === "(") depth += 1
      if (char === ")") depth -= 1
      CommitHygiene.scanInside(state)
    }
    return false
  }

  static scanExpansions(text, steps) {
    const state = { text, at: 0, steps, heredocs: [] }
    while (state.at < text.length) CommitHygiene.scanInside(state)
  }

  static ansiC(body) {
    const pattern = /\\(x[0-9A-Fa-f]{1,2}|u[0-9A-Fa-f]{1,4}|U[0-9A-Fa-f]{1,8}|[0-7]{1,3}|c[^]|[^])/g
    return body.replace(pattern, (match, code) => {
      if (/^[xuU]./.test(code)) {
        const point = Number.parseInt(code.slice(1), 16)
        return point > 0x10ffff ? match : String.fromCodePoint(point)
      }
      if (/^[0-7]/.test(code)) return String.fromCharCode(Number.parseInt(code, 8) & 0xff)
      if (code.length === 2) return String.fromCharCode(code.charCodeAt(1) & 0x1f)
      return CommitHygiene.ANSI_C[code] ?? code
    })
  }

  static skipHeredocs(state) {
    for (const doc of state.heredocs.splice(0)) {
      const lines = []
      while (state.at < state.text.length) {
        const end = state.text.indexOf("\n", state.at)
        const stop = end === -1 ? state.text.length : end
        const line = state.text.slice(state.at, stop)
        state.at = Math.min(stop + 1, state.text.length)
        if (line.trim() === doc.delimiter) break
        lines.push(doc.tabs ? line.replace(/^\t+/, "") : line)
      }
      doc.input.text = `${lines.join("\n")}\n`
      if (doc.expands) CommitHygiene.scanExpansions(doc.input.text, state.steps)
    }
  }

  static finishWord(word) {
    const done = { text: word.text, dynamic: word.dynamic, glob: word.glob }
    if (!word.tilde) return done
    if (done.text === "~" || done.text.startsWith("~/"))
      done.text = os.homedir() + done.text.slice(1)
    else done.dynamic = true
    return done
  }

  static skipOptions(words, from, spec) {
    let i = from
    while (i < words.length && words[i].text.startsWith("-")) {
      const option = words[i].text
      i += spec.values.includes(option) ? 2 : 1
      if (option === "--") break
    }
    return i + spec.operands
  }

  static invocation(words) {
    let i = 0
    let piped = false
    for (;;) {
      while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[i].text)) i += 1
      const word = words[i]
      if (word === undefined) return null
      if (word.dynamic) break
      const name = path.basename(word.text)
      if (word.text === "function") i += 2
      else if (CommitHygiene.KEYWORDS.has(word.text)) i += 1
      else if (CommitHygiene.WRAPPERS.has(name)) {
        i = CommitHygiene.skipOptions(words, i + 1, CommitHygiene.WRAPPERS.get(name))
        if (name === "xargs") piped = true
      } else break
    }
    if (words[i] === undefined) return null
    const base = path.basename(words[i].text)
    const dynamic = words[i].dynamic && !/^[\w.+-]+$/.test(base)
    return { name: dynamic ? "" : base, args: words.slice(i + 1), piped, dynamic }
  }

  static gitInvocation(args) {
    let i = 0
    const dirs = []
    while (i < args.length && args[i].text.startsWith("-")) {
      const option = args[i].text
      if (option === "-C") {
        if (args[i + 1] !== undefined) dirs.push(args[i + 1])
        i += 2
      } else i += CommitHygiene.GIT_VALUE_OPTIONS.has(option) ? 2 : 1
    }
    const sub = args[i]
    if (sub === undefined) return null
    return { dirs, sub: sub.dynamic ? "" : sub.text, args: args.slice(i + 1) }
  }

  static isLong(text, name) {
    const base = text.split("=")[0]
    return base.length > 2 && name.startsWith(base)
  }

  static broadSpec(text) {
    const body = text.replace(/^:\([^)]*\)/, "").replace(/^:\//, "")
    const segments = body.split("/").filter((segment) => segment !== "" && segment !== ".")
    return segments.every((segment) => segment === ".." || /^[*?.]+$/.test(segment))
  }

  static isExclusion(text) {
    return /^:[!^]/.test(text) || /^:\([^)]*exclude[^)]*\)/.test(text)
  }

  static addRequest(args, piped = false) {
    const request = {
      broad: null,
      dryRun: false,
      force: false,
      update: false,
      paths: [],
      unknown: piped ? "its paths come from xargs" : null,
    }
    let flag = null
    let interactive = false
    let pathspecs = false
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]
      const text = arg.text
      if (pathspecs || arg.dynamic || !text.startsWith("-")) {
        request.paths.push(arg)
      } else if (text === "--") {
        pathspecs = true
      } else if (text.startsWith("--")) {
        if (CommitHygiene.isLong(text, "--all") || text === "--no-ignore-removal") flag = text
        else if (CommitHygiene.isLong(text, "--update")) flag = text
        else if (CommitHygiene.isLong(text, "--no-dry-run")) request.dryRun = false
        else if (CommitHygiene.isLong(text, "--dry-run")) request.dryRun = true
        else if (CommitHygiene.isLong(text, "--force")) request.force = true
        else if (["--interactive", "--patch", "--edit"].includes(text)) interactive = true
        else if (text.startsWith("--pathspec-f")) {
          request.unknown = "its paths come from --pathspec-from-file"
          if (!text.includes("=") && !text.startsWith("--pathspec-file")) i += 1
        }
      } else {
        const flags = text.slice(1)
        if (flags.includes("A")) flag = "-A"
        else if (flags.includes("u")) flag = "-u"
        if (flags.includes("n")) request.dryRun = true
        if (flags.includes("f")) request.force = true
        if (/[ipe]/.test(flags)) interactive = true
      }
    }
    request.update = flag !== null && (flag === "-u" || CommitHygiene.isLong(flag, "--update"))
    if (interactive && request.paths.length === 0 && request.unknown === null) {
      request.unknown = "it is interactive, so what it stages depends on the answers it is given"
    }
    const included = request.paths.filter(
      (arg) => arg.dynamic || !CommitHygiene.isExclusion(arg.text),
    )
    const broad = included.find((arg) => !arg.dynamic && CommitHygiene.broadSpec(arg.text))
    const named = included.some((arg) => !arg.dynamic && !CommitHygiene.broadSpec(arg.text))
    if (flag !== null && !named) request.broad = flag
    else if (broad !== undefined) request.broad = broad.text
    else if (included.length === 0 && request.paths.length > 0)
      request.broad = request.paths[0].text
    return request
  }

  static broadPath(dir, paths) {
    const base = CommitHygiene.realpath(dir) ?? dir
    for (const arg of paths) {
      const text = arg.text
      const climbs = path.isAbsolute(text) || text.split("/").includes("..")
      if (arg.dynamic || arg.glob || text.startsWith(":") || !climbs) continue
      const target = path.resolve(base, text)
      const real = CommitHygiene.realpath(target) ?? target
      if (base === real || base.startsWith(real.endsWith(path.sep) ? real : real + path.sep)) {
        return text
      }
    }
    return null
  }

  static commitRequest(args) {
    const request = { all: false, paths: [] }
    let pathspecs = false
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]
      const text = arg.text
      if (pathspecs || !text.startsWith("-") || text === "-") {
        request.paths.push(arg)
      } else if (text === "--") {
        pathspecs = true
      } else if (text.startsWith("--")) {
        if (text === "--all") request.all = true
        else if (
          !text.includes("=") &&
          CommitHygiene.LONG_VALUE_FLAGS.some((name) => CommitHygiene.isLong(text, name))
        ) {
          i += 1
        }
      } else {
        const flags = text.slice(1)
        for (let j = 0; j < flags.length; j += 1) {
          const flag = flags[j]
          if (flag === "a") request.all = true
          if (CommitHygiene.ATTACHED_FLAGS.has(flag)) break
          if (CommitHygiene.VALUE_FLAGS.has(flag)) {
            if (j === flags.length - 1) i += 1
            break
          }
        }
      }
    }
    return request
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

  static secretReason(file, read) {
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
      const content = read(file)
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

  static topOf(dir, context) {
    if (!context.tops.has(dir)) context.tops.set(dir, CommitHygiene.toplevel(dir))
    return context.tops.get(dir)
  }

  static stagedNames(top) {
    const head = CommitHygiene.runGit(["rev-parse", "--verify", "-q", "HEAD"], top)
    const args =
      head === null
        ? ["ls-files", "-z"]
        : ["diff-index", "--cached", "--name-only", "-z", "--diff-filter=ACMR", "HEAD"]
    return CommitHygiene.nameList(CommitHygiene.runGit(args, top))
  }

  static trackedChanges(dir, specs) {
    const output = CommitHygiene.runGit(
      ["diff", "--no-relative", "--name-only", "-z", "--diff-filter=ACMR", "--", ...specs],
      dir,
    )
    return output === null ? null : CommitHygiene.nameList(output)
  }

  static readWorking(top, file) {
    try {
      return readFileSync(path.join(top, file), "utf8")
    } catch {
      return null
    }
  }

  static anchored(file) {
    const parent = CommitHygiene.realpath(path.dirname(file))
    return parent === null ? file : path.join(parent, path.basename(file))
  }

  static pathKind(file, word) {
    if (word.text.startsWith(":")) return "pattern"
    let stat = null
    try {
      stat = lstatSync(file)
    } catch {
      stat = null
    }
    if (stat !== null) return stat.isDirectory() ? "folder" : "file"
    return word.glob || /[*?[]/.test(word.text) ? "pattern" : "missing"
  }

  static addedFiles(add, top, own) {
    if (!add.known) return { files: [], problem: "its directory comes from a shell expansion" }
    if (add.unknown !== null) return { files: [], problem: add.unknown }
    if (top === null) return { files: [], problem: "there is no repository here yet" }
    const base = CommitHygiene.realpath(add.dir) ?? add.dir
    const files = []
    const specs = []
    for (const word of add.paths) {
      const shown = JSON.stringify(word.text)
      if (word.dynamic) return { files, problem: `${shown} is expanded by the shell` }
      const file = CommitHygiene.anchored(path.resolve(base, word.text))
      const kind = CommitHygiene.pathKind(file, word)
      const name = path.relative(top, file).split(path.sep).join("/")
      if (kind === "file" || kind === "missing") {
        if (name.length > 0 && !name.startsWith("../")) files.push(name)
        if (kind === "missing" && add.unstable !== null && !add.created.has(file)) {
          return {
            files,
            problem: `${shown} does not exist yet and ${add.unstable} runs before the add, so it may become a folder`,
          }
        }
      } else if (!own()) {
        return {
          files,
          problem: `${shown} is a folder or a pattern outside the session's project, where the hook does not read the working tree`,
        }
      } else if (add.unstable !== null) {
        return {
          files,
          problem: `${add.unstable} runs before the add and may write into ${shown}`,
        }
      } else specs.push(kind === "folder" ? `:(literal)${word.text}` : word.text)
    }
    if (specs.length === 0) return { files, problem: null }
    const exclude = add.force ? [] : ["--exclude-standard"]
    const others = add.update
      ? ""
      : CommitHygiene.runGit(
          ["ls-files", "-z", "--full-name", "--others", ...exclude, "--", ...specs],
          base,
        )
    const changed = CommitHygiene.trackedChanges(base, specs)
    if (others === null || changed === null) {
      return { files, problem: `git could not list ${specs.join(" ")}` }
    }
    return { files: [...files, ...CommitHygiene.nameList(others), ...changed], problem: null }
  }

  static findings(top, sources) {
    const globs = CommitHygiene.blockedGlobs(top).map((glob) => ({
      glob,
      pattern: CommitHygiene.globToRegExp(glob),
    }))
    const seen = new Set()
    const secrets = []
    const data = []
    for (const { files, read, note } of sources) {
      for (const file of files) {
        if (seen.has(file)) continue
        seen.add(file)
        const reason = CommitHygiene.secretReason(file, read)
        const hit = reason === null ? globs.find(({ pattern }) => pattern.test(file)) : undefined
        if (reason !== null) secrets.push(`${file} (${reason}${note})`)
        else if (hit !== undefined) data.push(`${file} (matches ${hit.glob}${note})`)
      }
    }
    return { secrets, data }
  }

  static commitDenial(dir, request, context) {
    const top = CommitHygiene.topOf(dir, context)
    const chain = context.pending.filter(
      (add) => !add.known || CommitHygiene.topOf(add.dir, context) === top,
    )
    if (top === null && chain.length === 0) return null
    const own = () => top !== null && top === CommitHygiene.topOf(context.projectDir, context)
    const added = []
    let problem = null
    for (const add of chain) {
      const result = CommitHygiene.addedFiles(add, top, own)
      added.push(...result.files)
      if (problem === null) problem = result.problem
    }
    if (top === null) return { deny: true, reason: CommitHygiene.chainMessage(problem) }
    const base = CommitHygiene.realpath(dir) ?? dir
    const named = request.paths.filter((word) => !word.dynamic).map((word) => word.text)
    const everything = request.all || named.length < request.paths.length
    const tracked = []
    const reads = (everything || named.length > 0) && own()
    if (reads && everything) tracked.push(...(CommitHygiene.trackedChanges(top, []) ?? []))
    else if (reads) tracked.push(...(CommitHygiene.trackedChanges(base, named) ?? []))
    else {
      for (const text of named) {
        const file = CommitHygiene.anchored(path.resolve(base, text))
        const name = path.relative(top, file).split(path.sep).join("/")
        if (name.length > 0 && !name.startsWith("../")) tracked.push(name)
      }
    }
    const working = (file) => CommitHygiene.readWorking(top, file)
    const findings = CommitHygiene.findings(top, [
      {
        files: CommitHygiene.stagedNames(top),
        read: (file) => CommitHygiene.runGit(["cat-file", "blob", `:${file}`], top),
        note: "",
      },
      { files: tracked, read: working, note: "" },
      { files: added, read: working, note: "; staged by this command" },
    ])
    context.pending = context.pending.filter((add) => !chain.includes(add))
    if (findings.secrets.length > 0 || findings.data.length > 0) {
      return { deny: true, reason: CommitHygiene.commitMessage(findings) }
    }
    return problem === null ? null : { deny: true, reason: CommitHygiene.chainMessage(problem) }
  }

  static addMessage(form) {
    return [
      `Blanket staging refused by ts-house-rules commit hygiene (git add ${form}).`,
      "That stages more than the paths you name: -A, --all, -u and --update without a named",
      "path, a folder that is the working directory or above it (., ..), and a bare glob (*)",
      "are all refused.",
      "Stage the paths you mean by name (git add <path> ...; a named path that was deleted is",
      "staged as a deletion), then review `git diff --cached --name-only` before committing.",
    ].join("\n")
  }

  static chainMessage(problem) {
    return [
      "Commit refused by ts-house-rules commit hygiene: this command stages and commits in one",
      `call, and the hook cannot tell what the git add stages (${problem}).`,
      "Run the git add in one call, review `git diff --cached --name-only`, then run the",
      "git commit in a second call, where the staged list is checked.",
    ].join("\n")
  }

  static directoryMessage() {
    return [
      "Commit refused by ts-house-rules commit hygiene: the hook cannot tell which repository",
      "this git commit runs in, because its directory comes from a shell expansion.",
      "Write the path out (cd <path> or git -C <path>) so the staged files can be checked;",
      '$PWD and "$(git rev-parse --show-toplevel)" are understood, other variables are not.',
    ].join("\n")
  }

  static literalMessage(problem) {
    return [
      "Command refused by ts-house-rules commit hygiene: the hook cannot tell what this command",
      `runs (${problem}).`,
      "Write the git command literally (git add <path> ..., git commit -m ...) so that it can",
      "be checked; if the program is not git, write its name out the same way.",
    ].join("\n")
  }

  static commitMessage(findings) {
    const lines = ["Commit refused by ts-house-rules commit hygiene."]
    if (findings.secrets.length > 0) {
      lines.push("Files in this commit that look like secrets:")
      for (const entry of findings.secrets) lines.push(`  - ${entry}`)
    }
    if (findings.data.length > 0) {
      lines.push(
        `Files in this commit matching commitHygiene.blocked (${CommitHygiene.CONFIG_FILE}):`,
      )
      for (const entry of findings.data) lines.push(`  - ${entry}`)
    }
    lines.push(
      "Unstage them (git restore --staged <path>), or leave them out of the git add, and add them to .gitignore if they must never be committed.",
      `If a match is wrong, rename the file or change commitHygiene.blocked in ${CommitHygiene.CONFIG_FILE}; ask the user first.`,
    )
    return lines.join("\n")
  }

  static expand(word, scope, context) {
    if (!word.dynamic) return word.text
    const match = scope.known ? CommitHygiene.HERE.exec(word.text) : null
    if (match === null) return null
    const base = match[1].includes("toplevel") ? CommitHygiene.topOf(scope.dir, context) : scope.dir
    return base === null ? null : base + match[2]
  }

  static settle(word, scope, context) {
    const text = word.dynamic ? CommitHygiene.expand(word, scope, context) : null
    return text === null ? word : { text, dynamic: false, glob: false }
  }

  static changeDir(scope, name, args, context) {
    const here = { dir: scope.dir, known: scope.known }
    if (name === "popd") {
      const back = scope.stack.pop()
      if (back === undefined) scope.known = false
      else Object.assign(scope, back)
      return
    }
    const target = args.find((arg) => arg.dynamic || arg.text === "-" || !arg.text.startsWith("-"))
    const text = target === undefined ? null : CommitHygiene.expand(target, scope, context)
    if (name === "pushd") scope.stack.push(here)
    if (target === undefined) {
      scope.dir = os.homedir()
      scope.known = name === "cd"
    } else if (text === null) {
      scope.known = false
    } else if (text === "-") {
      if (scope.previous === null) scope.known = false
      else Object.assign(scope, scope.previous)
    } else {
      if (path.isAbsolute(text)) scope.known = true
      scope.dir = path.resolve(scope.dir, text)
    }
    scope.previous = here
  }

  static shellMode(args) {
    let command = false
    let stdin = false
    let i = 0
    while (i < args.length) {
      const text = args[i].text
      if (args[i].dynamic || !/^[-+]./.test(text)) break
      i += 1
      if (text === "--") break
      if (text.startsWith("--")) {
        if (text === "--rcfile" || text === "--init-file") i += 1
        continue
      }
      if (text.startsWith("-") && text.includes("c")) command = true
      if (text.startsWith("-") && text.includes("s")) stdin = true
      if (/[oO]$/.test(text)) i += 1
    }
    const word = args[i] ?? null
    if (command) return { kind: "command", word }
    return stdin || word === null ? { kind: "stdin", word: null } : { kind: "file", word }
  }

  static outputText(step) {
    const invocation = CommitHygiene.invocation(step.words)
    if (invocation === null) return null
    const texts = invocation.args.map((arg) => arg.text)
    if (invocation.name === "echo") {
      let i = 0
      while (i < texts.length && /^-[neE]+$/.test(texts[i])) i += 1
      return `${CommitHygiene.ansiC(texts.slice(i).join(" "))}\n`
    }
    if (invocation.name === "printf") {
      const [format = "", ...values] = texts[0] === "--" ? texts.slice(1) : texts
      let used = 0
      let output = ""
      do {
        const before = used
        output += CommitHygiene.ansiC(format).replace(/%%|%[-+ #0-9.]*[a-zA-Z]/g, (match) => {
          if (match === "%%") return "%"
          used += 1
          return values[used - 1] ?? ""
        })
        if (used === before) break
      } while (used < values.length)
      return output
    }
    if (invocation.name === "cat" && texts.every((text) => text === "-")) {
      return step.input === null ? null : step.input.text
    }
    return null
  }

  static inputText(step) {
    if (step.input !== null) return step.input.text
    return step.feeder === null ? null : CommitHygiene.outputText(step.feeder)
  }

  static producedText(word) {
    if (!word.dynamic || !/^[<$]\(/.test(word.text)) return null
    const state = { text: `$${word.text.slice(1)}`, at: 0, steps: [], heredocs: [] }
    CommitHygiene.scanDollar(state, CommitHygiene.blank(), true)
    if (state.at < state.text.length) return null
    const texts = state.steps
      .filter((made) => made.kind === "command")
      .map((made) => CommitHygiene.outputText(made))
    return texts.length === 0 || texts.includes(null) ? null : texts.join("")
  }

  static fileText(step, file) {
    if (CommitHygiene.STDIN_FILES.has(file.text)) return CommitHygiene.inputText(step)
    return CommitHygiene.producedText(file)
  }

  static shellText(step, mode) {
    if (mode.kind === "stdin") return CommitHygiene.inputText(step)
    if (mode.kind === "file") return CommitHygiene.fileText(step, mode.word)
    if (mode.word === null) return null
    return CommitHygiene.producedText(mode.word) ?? mode.word.text
  }

  static scriptText(step, name, args) {
    if (CommitHygiene.SHELLS.has(name)) {
      const text = CommitHygiene.shellText(step, CommitHygiene.shellMode(args))
      return text === null ? null : { text, own: false }
    }
    if (name === "eval") {
      const texts = args.map((arg) => CommitHygiene.producedText(arg) ?? arg.text)
      return { text: texts.join(" "), own: true }
    }
    if (name === "source" || name === ".") {
      const file = args.find((arg) => arg.text !== "--")
      const text = file === undefined ? null : CommitHygiene.fileText(step, file)
      return text === null ? null : { text, own: true }
    }
    if (name === "trap") {
      const rest = args.length > 0 && args[0].text === "--" ? args.slice(1) : args
      if (rest.length < 2 || /^-[lp]?$/.test(rest[0].text)) return null
      return { text: rest[0].text, own: false }
    }
    return null
  }

  static creations(name, args) {
    if (name !== "touch" && name !== "tee") return []
    const values = name === "touch" ? ["-d", "-t", "-r"] : []
    const words = []
    for (let i = 0; i < args.length; i += 1) {
      if (values.includes(args[i].text)) i += 1
      else if (args[i].dynamic || !args[i].text.startsWith("-")) words.push(args[i])
    }
    return words
  }

  static noteCreated(words, dir, known, context) {
    const base = CommitHygiene.realpath(dir) ?? dir
    for (const word of words) {
      if (word.dynamic || !(known || path.isAbsolute(word.text))) continue
      context.created.add(CommitHygiene.anchored(path.resolve(base, word.text)))
    }
  }

  static moveTargets(args, dir) {
    const operands = args.filter((arg) => arg.dynamic || !arg.text.startsWith("-"))
    if (operands.length < 2 || operands.some((arg) => arg.dynamic)) return []
    const base = CommitHygiene.realpath(dir) ?? dir
    const last = operands[operands.length - 1]
    const target = path.resolve(base, last.text)
    const into = operands.length > 2 || CommitHygiene.pathKind(target, last) === "folder"
    const targets = []
    for (const source of operands.slice(0, -1)) {
      const from = path.resolve(base, source.text)
      if (CommitHygiene.pathKind(from, source) !== "file") continue
      targets.push(into ? path.join(target, path.basename(from)) : target)
    }
    return targets
  }

  static pendingAdd(request, dir, known, context) {
    return { ...request, dir, known, unstable: context.unstable, created: context.created }
  }

  static namedAdd(paths, dir, known, context) {
    const request = {
      broad: null,
      dryRun: false,
      force: false,
      update: false,
      paths,
      unknown: null,
    }
    return CommitHygiene.pendingAdd(request, dir, known, context)
  }

  static gitStep(step, invocation, scope, context) {
    const git = CommitHygiene.gitInvocation(invocation.args)
    if (git === null) {
      if (!invocation.piped) return null
      return {
        deny: true,
        reason: CommitHygiene.literalMessage("xargs supplies the git subcommand"),
      }
    }
    if (git.sub === "") {
      return {
        deny: true,
        reason: CommitHygiene.literalMessage("the git subcommand comes from a shell expansion"),
      }
    }
    let dir = scope.dir
    let known = scope.known
    for (const next of git.dirs) {
      const text = CommitHygiene.expand(next, scope, context)
      if (text === null) known = false
      else if (path.isAbsolute(text)) known = true
      dir = path.resolve(dir, text ?? next.text)
    }
    const args = git.args.map((arg) => CommitHygiene.settle(arg, scope, context))
    if (git.sub === "add" || git.sub === "stage") {
      const add = CommitHygiene.addRequest(args, invocation.piped)
      if (add.dryRun) return null
      const broad = add.broad ?? (known ? CommitHygiene.broadPath(dir, add.paths) : null)
      if (broad !== null) return { deny: true, reason: CommitHygiene.addMessage(broad) }
      context.pending.push(CommitHygiene.pendingAdd(add, dir, known, context))
      return null
    }
    if (git.sub === "mv" && known) {
      const targets = CommitHygiene.moveTargets(args, dir)
      const paths = targets.map((text) => ({ text, dynamic: false, glob: false }))
      CommitHygiene.noteCreated(paths, dir, known, context)
      if (paths.length > 0) context.pending.push(CommitHygiene.namedAdd(paths, dir, known, context))
    }
    if (git.sub === "update-index") {
      const paths = args.filter((arg) => arg.dynamic || !arg.text.startsWith("-"))
      if (paths.length > 0) context.pending.push(CommitHygiene.namedAdd(paths, dir, known, context))
    }
    if (git.sub !== "commit") {
      if (!CommitHygiene.READ_ONLY.has(git.sub) || step.writes) context.unstable = `git ${git.sub}`
      return null
    }
    context.unstable = "git commit"
    if (!known) return { deny: true, reason: CommitHygiene.directoryMessage() }
    return CommitHygiene.commitDenial(dir, CommitHygiene.commitRequest(args), context)
  }

  static runStep(step, scopes, context) {
    const scope = scopes[scopes.length - 1]
    CommitHygiene.noteCreated(step.outputs, scope.dir, scope.known, context)
    const invocation = CommitHygiene.invocation(step.words)
    if (invocation === null) return null
    const { name, args } = invocation
    if (name === "cd" || name === "pushd" || name === "popd") {
      CommitHygiene.changeDir(scope, name, args, context)
      return null
    }
    if (name === "git") return CommitHygiene.gitStep(step, invocation, scope, context)
    const git = invocation.dynamic ? CommitHygiene.gitInvocation(args) : null
    if (git !== null && CommitHygiene.STAGING.has(git.sub)) {
      const problem = `its program comes from a shell expansion and its arguments read like git ${git.sub}`
      return { deny: true, reason: CommitHygiene.literalMessage(problem) }
    }
    const script = CommitHygiene.scriptText(step, name, args)
    if (script !== null) {
      const inner = CommitHygiene.scan(script.text)
      const steps = script.own ? inner : [{ kind: "open" }, ...inner, { kind: "close" }]
      return CommitHygiene.walk(steps, scopes, context)
    }
    CommitHygiene.noteCreated(CommitHygiene.creations(name, args), scope.dir, scope.known, context)
    if (!CommitHygiene.INERT.has(name) || step.writes) {
      context.unstable = invocation.dynamic ? "a program named by a shell expansion" : name
    }
    return null
  }

  static walk(steps, scopes, context) {
    for (const step of steps) {
      const scope = scopes[scopes.length - 1]
      if (step.kind === "open") scopes.push({ ...scope, stack: [...scope.stack] })
      else if (step.kind === "close") {
        if (scopes.length > 1) scopes.pop()
      } else {
        const denial = CommitHygiene.runStep(step, scopes, context)
        if (denial !== null) return denial
      }
    }
    return null
  }

  static check(command, startCwd, projectDir = startCwd) {
    const context = {
      projectDir,
      tops: new Map(),
      pending: [],
      created: new Set(),
      unstable: null,
    }
    const scopes = [{ dir: startCwd, known: true, previous: null, stack: [] }]
    return CommitHygiene.walk(CommitHygiene.scan(command), scopes, context) ?? { deny: false }
  }

  static mentionsGit(command) {
    const plain = command.replace(/\\\n/g, "").replace(/["'\\]/g, "")
    return plain.includes("git") || /\$'[^']*\\[xuU0-7]/.test(command)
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
    if (typeof command !== "string" || !CommitHygiene.mentionsGit(command)) return { deny: false }
    const cwd = typeof input.cwd === "string" && input.cwd.length > 0 ? input.cwd : fallbackCwd
    const project = process.env.CLAUDE_PROJECT_DIR
    return CommitHygiene.check(command, cwd, project && project.length > 0 ? project : cwd)
  }

  static async main() {
    const problem = CommitHygiene.nodeProblem(process.versions.node)
    if (problem !== null) {
      process.stderr.write(`${problem}\n`)
      process.exit(1)
    }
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
