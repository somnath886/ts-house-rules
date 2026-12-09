import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export class CommitHygiene {
  static started = Date.now()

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
    [
      "env",
      {
        values: ["-u", "--unset", "-C", "--chdir", "-S", "--split-string"],
        operands: 0,
        cluster: /^-[A-Za-z]+[SuC]$/,
        last: /^(-[A-Za-z]*S.*|--split-string(=.*)?)$/,
      },
    ],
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

  static SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "ash", "mksh", "yash"])

  static SCRIPT_MAX = 131072

  static REMOTE = new Set([
    "ssh",
    "mosh",
    "rsh",
    "docker",
    "podman",
    "nerdctl",
    "kubectl",
    "vagrant",
    "wsl",
    "multipass",
    "limactl",
  ])

  static CARRIER_FLAGS = new Map([
    ["su", ["-c", "--command", "--session-command"]],
    ["runuser", ["-c", "--command", "--session-command"]],
    ["sg", ["-c"]],
    ["script", ["-c", "--command"]],
    ["flock", ["-c", "--command"]],
    ["nix-shell", ["--run", "--command"]],
    ["entr", ["-s"]],
    ["expect", ["-c"]],
    ["fish", ["-c", "--command"]],
    ["csh", ["-c"]],
    ["tcsh", ["-c"]],
    ["nu", ["-c", "--commands"]],
    ["xonsh", ["-c"]],
    ["elvish", ["-c"]],
    ["pwsh", ["-c", "-Command", "-command"]],
    ["powershell", ["-c", "-Command", "-command"]],
  ])

  static JOINERS = new Set([
    "watch",
    "parallel",
    "sem",
    "hyperfine",
    "concurrently",
    "watchexec",
    "nodemon",
    "devbox",
    "pm2",
    "tmux",
    "screen",
    "zellij",
    "run-p",
    "run-s",
    "npm-run-all",
  ])

  static FILE_TOOLS = new Set([
    "chmod",
    "chown",
    "touch",
    "cp",
    "mv",
    "rm",
    "ln",
    "install",
    "mkdir",
    "tee",
    "dd",
    "sed",
    "shellcheck",
    "shfmt",
    "prettier",
    "eslint",
    "less",
    "more",
    "bat",
    "open",
    "code",
  ])

  static OTHER_RUNNERS = new Set(["tclsh", "wish", "expect", "julia", "groovy", "elixir", "swift"])

  static EXTENSIONS = new Map([
    ["py", "python3"],
    ["js", "node"],
    ["mjs", "node"],
    ["cjs", "node"],
    ["ts", "node"],
    ["tsx", "node"],
    ["rb", "ruby"],
    ["pl", "perl"],
    ["php", "php"],
    ["lua", "lua"],
    ["awk", "awk"],
    ["r", "Rscript"],
  ])

  static PROSE_FILES = /\.(md|mdx|txt|rst|adoc|json|csv|tsv|html|css|svg|log|patch|diff)$/i

  static SUPPLIERS = new Set(["find", "fd", "fdfind", "parallel"])

  static INTERPRETERS = [
    {
      pattern: /^(python|pypy)[0-9.]*$/,
      inline: /^-[A-Za-z]*c$/,
      attached: /^-[bBdEiIOqsSuvx]*c([^]+)$/,
      values: ["-W", "-X"],
      stop: ["-m"],
      verb: null,
      positional: false,
      comment: "#",
      quotes: false,
      runs: /\b(system|popen\w*|subprocess|spawn\w*|exec\w*|pty|commands|check_output|check_call|getoutput|getstatusoutput|eval|__import__|importlib|getattr|compile|runpy|pexpect|plumbum|invoke|startfile)\b/,
    },
    {
      pattern: /^(node|nodejs|bun|tsx|ts-node)$/,
      inline: /^(-e|-p|-pe|--eval|--print)$/,
      attached: /^(?:-[pe]{1,2}|--eval=|--print=)([^]+)$/,
      values: ["-r", "--require", "--import", "--loader", "-C", "--conditions"],
      preload: ["-r", "--require", "--import", "--loader"],
      stop: [],
      verb: null,
      positional: false,
      comment: "//",
      quotes: false,
      runs: /child_process|process\.binding|\bexeca\b|\bshelljs\b|\bzx\b|\$`|\bBun\.(spawn|\$)|\bDeno\.|\beval\b|\bFunction\b|(require|import)\s*\((?!\s*(["'`])[^"'`+]*\3\s*\))/,
    },
    {
      pattern: /^deno$/,
      inline: /^$/,
      attached: null,
      values: [],
      stop: [],
      verb: "eval",
      positional: false,
      comment: "//",
      quotes: false,
      runs: /\bDeno\.|child_process|\beval\b|\bFunction\b/,
    },
    {
      pattern: /^perl[0-9.]*$/,
      inline: /^-(?![MmI])[0-9A-Za-z]*[eE]$/,
      attached: /^-(?![MmI])[0-9A-Za-z]*?[eE]([^]+)$/,
      values: ["-I"],
      stop: [],
      verb: null,
      positional: false,
      comment: "#",
      quotes: true,
      runs: /\b(system|exec|qx|open|fork|IPC|eval|readpipe)\b|`|\|/,
    },
    {
      pattern: /^ruby[0-9.]*$/,
      inline: /^-[lnpaw]*e$/,
      attached: /^-[lnpaw]*e([^]+)$/,
      values: ["-I", "-r"],
      stop: [],
      verb: null,
      positional: false,
      comment: "#",
      quotes: true,
      runs: /\b(system|exec|spawn|popen\w*|Open3|IO|Process|Kernel|send|eval|fork|PTY)\b|`|%x/,
    },
    {
      pattern: /^php[0-9.]*$/,
      inline: /^(-r|--run)$/,
      attached: /^(?:-r|--run=)([^]+)$/,
      values: ["-d", "-c"],
      stop: [],
      verb: null,
      positional: false,
      comment: "//",
      quotes: true,
      runs: /\b(exec|system|passthru|shell_exec|popen|proc_open|pcntl_exec|eval|assert|call_user_func\w*)\b|`/,
    },
    {
      pattern: /^(lua|luajit)[0-9.]*$/,
      inline: /^-e$/,
      attached: /^-e([^]+)$/,
      values: ["-l"],
      stop: [],
      verb: null,
      positional: false,
      comment: "--",
      quotes: false,
      runs: /\b(execute|popen|load|loadstring|dofile|require)\b/,
    },
    {
      pattern: /^(Rscript|osascript)$/,
      inline: /^-e$/,
      attached: /^-e([^]+)$/,
      values: ["-l"],
      stop: [],
      verb: null,
      positional: false,
      comment: "#",
      quotes: false,
      runs: /\b(system2?|shell|processx|sys|eval|parse|doShellScript)\b|do shell script|run script/,
    },
    {
      pattern: /^[gmn]?awk$/,
      inline: /^(-e|--source)$/,
      attached: /^--source=([^]+)$/,
      values: ["-F", "-v"],
      stop: [],
      verb: null,
      positional: true,
      comment: "#",
      quotes: false,
      runs: /\b(system|getline)\b|\|/,
    },
  ]

  static CONFIG_ENV = /^(GIT_CONFIG|GIT_EXEC_PATH$|HOME$|XDG_CONFIG_HOME$|PATH$)/

  static COMMAND_ENV =
    /^(GIT_EXTERNAL_DIFF|GIT_EDITOR|GIT_SEQUENCE_EDITOR|GIT_PAGER|GIT_SSH_COMMAND|GIT_ASKPASS|EDITOR|VISUAL|PAGER)$/

  static STARTUP_ENV = /^(ENV|BASH_ENV|ZDOTDIR)$/

  static HOOK_FILE = /(^|\/)(\.git\/(.*\/)?hooks|\.husky)\/[^/]+$/

  static STAGING_TEXT = /\bgit\b[^\n;|&]*\b(add|stage|commit)\b/

  static DECODES =
    /\b(base64|base32|gbase64)\s+(-\w*[dD]\w*|--decode)\b|\bxxd\s+-\w*r|\buudecode\b|\bopenssl\s+(enc|base64)\b[^|;&]*\s-d\b|\brev\b/

  static RUNS_FILES = /(^|[\s;&|(])(\.|source|sh|bash|zsh|dash|ksh)\s+\S/

  static TOO_DEEP = "it nests expansions too deeply to read"

  static OVERLOAD = "it is too long to read"

  static SLOW = "the hook ran out of time reading it"

  static MAX_DEPTH = 200

  static MAX_STEPS = 20000

  static MAX_SCANS = 50000

  static MAX_CALLS = 4

  static scanned = 0

  static MAX_MS = 20000

  static CONFIG_FILE_PATH = /(^|\/)(\.gitconfig|\.git\/config|git\/config)$/

  static PROBES = new Set(["-v", "-V", "--version", "version", "-h", "--help"])

  static DECLARERS = new Set(["export", "declare", "local", "typeset", "readonly"])

  static OPENERS = new Set(["if", "while", "until", "for", "case", "select", "{", "function"])

  static CLOSERS = new Set(["fi", "done", "esac", "}"])

  static STDIN_FILES = new Set(["/dev/stdin", "/dev/fd/0", "/proc/self/fd/0"])

  static STAGING = new Set(["add", "stage", "commit"])

  static EXEC_SUBS = new Set([
    "rebase",
    "bisect",
    "submodule",
    "difftool",
    "mergetool",
    "filter-branch",
    "for-each-repo",
  ])

  static ALIASABLE = new Set([
    "gui",
    "citool",
    "archimport",
    "cvsexportcommit",
    "cvsimport",
    "cvsserver",
    "p4",
    "send-email",
    "subtree",
    "instaweb",
    "imap-send",
    "backfill",
    "last-modified",
    "repo",
    "refs",
    "replay",
    "diagnose",
    "bugreport",
  ])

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
    "man",
    "tldr",
    "whatis",
    "apropos",
    "whereis",
    "help",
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

  static GIT_COMMANDS = new Set(
    (
      "add am annotate apply archimport archive backfill bisect blame branch bugreport bundle " +
      "cat-file check-attr check-ignore check-mailmap check-ref-format checkout checkout-index " +
      "cherry cherry-pick citool clean clone column commit commit-graph commit-tree config " +
      "count-objects credential credential-cache credential-store cvsexportcommit cvsimport " +
      "cvsserver daemon describe diagnose diff diff-files diff-index diff-tree difftool " +
      "fast-export fast-import fetch fetch-pack filter-branch fmt-merge-msg for-each-ref " +
      "for-each-repo format-patch fsck fsck-objects gc get-tar-commit-id grep gui hash-object " +
      "help hook http-backend http-fetch http-push imap-send index-pack init init-db instaweb " +
      "interpret-trailers last-modified log ls-files ls-remote ls-tree mailinfo mailsplit " +
      "maintenance merge merge-base merge-file merge-index merge-octopus merge-one-file " +
      "merge-ours merge-recursive merge-resolve merge-subtree merge-tree mergetool mktag mktree " +
      "multi-pack-index mv name-rev notes p4 pack-objects pack-redundant pack-refs patch-id " +
      "prune prune-packed pull push quiltimport range-diff read-tree rebase receive-pack reflog " +
      "refs remote repack replace replay repo request-pull rerere reset restore rev-list " +
      "rev-parse revert rm send-email send-pack shell shortlog show show-branch show-index " +
      "show-ref sparse-checkout stage stash status stripspace submodule subtree switch " +
      "symbolic-ref tag unpack-file unpack-objects update-index update-ref update-server-info " +
      "upload-archive upload-pack var verify-commit verify-pack verify-tag version whatchanged " +
      "worktree write-tree"
    ).split(" "),
  )

  static nodeProblem(version) {
    const major = Number(String(version).split(".")[0])
    if (Number.isInteger(major) && major >= CommitHygiene.MIN_NODE) return null
    return (
      `ts-house-rules commit hygiene did not run: it needs Node ${CommitHygiene.MIN_NODE} or later ` +
      `and this is Node ${version}. Staged files were not checked.`
    )
  }

  static scan(command) {
    CommitHygiene.scanned = 0
    const state = { text: command, at: 0, steps: [], heredocs: [], level: 0 }
    CommitHygiene.scanCommands(state, null)
    return state.steps
  }

  static blank() {
    return {
      text: "",
      dynamic: false,
      glob: false,
      tilde: false,
      quoted: false,
      refs: [],
      opaque: false,
    }
  }

  static scanCommands(state, closer) {
    const { text } = state
    let words = []
    let outputs = []
    let writes = false
    let input = null
    let source = null
    let feeder = null
    let lead = null
    let word = null
    let redirect = null
    let depth = 0
    let braces = 0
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
      if (redirect === "in") source = CommitHygiene.finishWord(done)
      const written = redirect === "out" || redirect === "append"
      if (written && (done.dynamic || done.text !== "/dev/null")) {
        writes = true
        const target = CommitHygiene.finishWord(done)
        if (redirect === "append") target.append = true
        outputs.push(target)
      }
      if (redirect === "dup" && (done.dynamic || !/^[0-9]*-?$/.test(done.text))) writes = true
      redirect = null
    }
    const endCommand = () => {
      endWord()
      redirect = null
      const empty = words.length === 0 && outputs.length === 0 && source === null
      const step = empty ? null : { kind: "command", words, writes, outputs, input, feeder }
      if (step !== null && source !== null) step.source = source
      if (step !== null && lead !== null) step.lead = lead
      input = null
      source = null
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
        CommitHygiene.scanBackticks(state, begin())
      } else if (char === "\n") {
        endCommand()
        lead = null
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
        if (feeder !== null) feeder.pipes = true
        lead = "|"
        state.at += next === "&" ? 2 : 1
      } else if (char === ";" || char === "|" || (char === "&" && next !== ">")) {
        endCommand()
        feeder = null
        if (char === ";") lead = null
        else if (char === "|") lead = "||"
        else lead = text[state.at - 1] === "&" ? "&&" : "&"
        state.at += char === "|" ? 2 : 1
      } else if (
        char === "(" &&
        next === "(" &&
        word === null &&
        text.includes("))", state.at + 2) &&
        CommitHygiene.opensArithmetic(words)
      ) {
        const start = state.at
        state.at += 2
        if (CommitHygiene.scanArithmetic(state)) state.steps.push({ kind: "arithmetic" })
        else {
          state.at = start + 1
          state.steps.push({ kind: "open" })
          depth += 1
          lead = null
        }
      } else if (
        char === "(" &&
        word !== null &&
        !word.quoted &&
        /^[A-Za-z_][A-Za-z0-9_]*\+?=$/.test(word.text)
      ) {
        CommitHygiene.scanArray(state, word)
      } else if (char === "(") {
        endCommand()
        state.steps.push({ kind: "open" })
        depth += 1
        lead = null
        state.at += 1
      } else if (char === ")") {
        endCommand()
        lead = null
        state.at += 1
        if (depth === 0 && closer === ")") return
        if (depth > 0) {
          depth -= 1
          state.steps.push({ kind: "close" })
        }
      } else if (
        (char === "<" || char === ">") &&
        word !== null &&
        !word.quoted &&
        /^[A-Za-z_][A-Za-z0-9_]*\[[^\]]*$/.test(word.text)
      ) {
        word.text += char
        state.at += 1
      } else if (char === "<" || char === ">" || char === "&") {
        if (word !== null && !/^[0-9]+$/.test(word.text)) endWord()
        word = null
        if (char !== "&" && next === "(") {
          state.at += 2
          CommitHygiene.scanNested(state, begin(), ")", state.at - 2)
        } else redirect = CommitHygiene.scanRedirect(state)
      } else if (char === "{" || char === "}") {
        const alone = word === null && (next === undefined || /\s|;/.test(next))
        if (alone && char === "{") braces += 1
        if (alone && char === "}" && braces > 0 && words.length > 0) endCommand()
        if (alone && char === "}" && braces > 0) braces -= 1
        begin().text += char
        if (!alone && char === "{") {
          word.dynamic = true
          word.opaque = true
        }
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
    if (first === ">" && text[state.at] === ">") {
      state.at += 1
      return "append"
    }
    if (text[state.at] === ">" || (first === ">" && text[state.at] === "|")) {
      state.at += 1
      return "out"
    }
    return first === ">" ? "out" : "in"
  }

  static scanNested(state, word, closer, start) {
    state.level += 1
    if (state.level > CommitHygiene.MAX_DEPTH) throw new Error(CommitHygiene.TOO_DEEP)
    state.steps.push({ kind: "open", captures: true })
    CommitHygiene.scanCommands(state, closer)
    state.steps.push({ kind: "close" })
    state.level -= 1
    word.dynamic = true
    word.opaque = true
    word.text += state.text.slice(start, state.at)
  }

  static scanBackticks(state, word) {
    const { text } = state
    const start = state.at
    let end = start + 1
    while (end < text.length && text[end] !== "`") end += text[end] === "\\" ? 2 : 1
    const body = text.slice(start + 1, end).replace(/\\([`$\\])/g, "$1")
    state.level += 1
    if (state.level > CommitHygiene.MAX_DEPTH) throw new Error(CommitHygiene.TOO_DEEP)
    const inner = { text: body, at: 0, steps: state.steps, heredocs: [], level: state.level }
    state.steps.push({ kind: "open", captures: true })
    CommitHygiene.scanCommands(inner, null)
    state.steps.push({ kind: "close" })
    state.level -= 1
    state.at = Math.min(end + 1, text.length)
    word.dynamic = true
    word.opaque = true
    word.text += text.slice(start, state.at)
  }

  static scanArray(state, word) {
    const start = state.at
    const outer = state.steps
    const name = word.text.replace(/\+?=$/, "")
    state.at += 1
    state.steps = []
    CommitHygiene.scanCommands(state, ")")
    const inner = state.steps
    state.steps = outer
    const texts = []
    let depth = 0
    for (const step of inner) {
      if (step.kind === "open") depth += 1
      if (step.kind === "close") depth -= 1
      if (step.kind === "command" && depth === 0) texts.push(...step.words.map((made) => made.text))
      else outer.push(step)
    }
    outer.push({ kind: "data", text: texts.join(" "), names: [name] })
    word.dynamic = true
    word.opaque = true
    word.text += state.text.slice(start, state.at)
  }

  static opensArithmetic(words) {
    const starts = ["for", "while", "until", "if", "elif", "time"]
    return words.every(
      (word) =>
        !word.dynamic && (CommitHygiene.KEYWORDS.has(word.text) || starts.includes(word.text)),
    )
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
        CommitHygiene.scanBackticks(state, word)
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
    let name = null
    state.level += 1
    CommitHygiene.scanned += 1
    if (state.level > CommitHygiene.MAX_DEPTH) throw new Error(CommitHygiene.TOO_DEEP)
    if (CommitHygiene.scanned > CommitHygiene.MAX_SCANS) throw new Error(CommitHygiene.OVERLOAD)
    if (next === "(" && text[start + 2] === "(" && text.includes("))", start + 3)) {
      state.at = start + 3
      if (!CommitHygiene.scanArithmetic(state)) {
        state.at = start + 2
        state.level -= 1
        CommitHygiene.scanNested(state, word, ")", start)
        return
      }
    } else if (next === "(") {
      state.at = start + 2
      state.level -= 1
      CommitHygiene.scanNested(state, word, ")", start)
      return
    } else if (next === "[") {
      state.at = start + 2
      let depth = 0
      while (state.at < text.length) {
        const char = text[state.at]
        if (char === "]" && depth === 0) break
        if (char === "[") depth += 1
        if (char === "]") depth -= 1
        CommitHygiene.scanInside(state, true)
      }
      state.at = Math.min(state.at + 1, text.length)
    } else if (next === "{") {
      state.at = start + 2
      CommitHygiene.scanBraced(state, quoted)
      const inner = text.slice(start + 2, state.at - 1)
      const closed = text[state.at - 1] === "}"
      if (closed && /^([A-Za-z_][A-Za-z0-9_]*|[1-9][0-9]*|[@*])$/.test(inner)) name = inner
      const sets = /^([A-Za-z_][A-Za-z0-9_]*):?=/.exec(inner)
      if (sets !== null) state.steps.push({ kind: "forget", names: [sets[1]] })
    } else if (!quoted && next === "'") {
      let end = start + 2
      while (end < text.length && text[end] !== "'") end += text[end] === "\\" ? 2 : 1
      const decoded = CommitHygiene.ansiC(text.slice(start + 2, end))
      const cut = decoded.indexOf("\0")
      word.quoted = true
      word.text += cut === -1 ? decoded : decoded.slice(0, cut)
      state.at = end + 1
      state.level -= 1
      return
    } else if (!quoted && next === '"') {
      state.at = start + 2
      word.quoted = true
      CommitHygiene.scanDouble(state, word)
      state.level -= 1
      return
    } else if (
      next !== undefined &&
      /[~=^]/.test(next) &&
      /[A-Za-z_~=^{]/.test(text[start + 2] ?? "")
    ) {
      state.at = start + 1
      while (state.at < text.length && /[~=^]/.test(text[state.at])) state.at += 1
      if (text[state.at] === "{") {
        state.at += 1
        CommitHygiene.scanBraced(state, quoted)
      } else {
        while (state.at < text.length && /[A-Za-z0-9_]/.test(text[state.at])) state.at += 1
      }
    } else if (next !== undefined && /[A-Za-z_]/.test(next)) {
      state.at = start + 2
      while (state.at < text.length && /[A-Za-z0-9_]/.test(text[state.at])) state.at += 1
      name = text.slice(start + 1, state.at)
      const close = text[state.at] === "[" ? text.indexOf("]", state.at) : -1
      if (close !== -1 && !/\s/.test(text.slice(state.at, close))) {
        state.at = close + 1
        name = null
      }
    } else if (next !== undefined && /[0-9@*#?$!-]/.test(next)) {
      state.at = start + 2
      if (/[1-9@*]/.test(next)) name = next
    } else {
      word.text += "$"
      state.at = start + 1
      state.level -= 1
      return
    }
    state.level -= 1
    const raw = text.slice(start, state.at)
    if (name === null) word.opaque = true
    else word.refs.push({ at: word.text.length, raw, name, quoted })
    word.dynamic = true
    word.text += raw
  }

  static scanInside(state, quoted = true) {
    const { text } = state
    const char = text[state.at]
    if (char === "\\") state.at += 2
    else if (char === "$") CommitHygiene.scanDollar(state, CommitHygiene.blank(), quoted)
    else if (char === "`") CommitHygiene.scanBackticks(state, CommitHygiene.blank())
    else state.at += 1
  }

  static scanBraced(state, quoted = true) {
    const { text } = state
    while (state.at < text.length) {
      const char = text[state.at]
      if (char === "}") {
        state.at += 1
        return
      }
      if (char === "'" && !quoted) {
        const end = text.indexOf("'", state.at + 1)
        state.at = end === -1 ? text.length : end + 1
      } else if (char === "'") {
        state.steps.push({ kind: "ambiguous" })
        state.at += 1
      } else if (char === '"') {
        state.at += 1
        CommitHygiene.scanDouble(state, CommitHygiene.blank())
      } else CommitHygiene.scanInside(state, quoted)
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
      CommitHygiene.scanInside(state, true)
    }
    return false
  }

  static scanExpansions(text, steps) {
    const state = { text, at: 0, steps, heredocs: [], level: 0 }
    while (state.at < text.length) CommitHygiene.scanInside(state, true)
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
        if ((doc.tabs ? line.replace(/^\t+/, "") : line) === doc.delimiter) break
        lines.push(doc.tabs ? line.replace(/^\t+/, "") : line)
      }
      doc.input.text = `${lines.join("\n")}\n`
      if (doc.expands) CommitHygiene.scanExpansions(doc.input.text, state.steps)
    }
  }

  static finishWord(word) {
    const done = { text: word.text, dynamic: word.dynamic, glob: word.glob }
    if (word.refs.length > 0 && !word.opaque && !word.tilde) done.refs = word.refs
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
      const cluster = spec.cluster !== undefined && spec.cluster.test(option)
      i += spec.values.includes(option) || cluster ? 2 : 1
      if (option === "--") break
      if (spec.last !== undefined && spec.last.test(option)) break
    }
    return i + spec.operands
  }

  static invocation(words) {
    let i = 0
    let piped = false
    const scripts = []
    const assigns = []
    for (;;) {
      while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[i].text)) {
        assigns.push(words[i])
        i += 1
      }
      const word = words[i]
      if (word === undefined) break
      if (word.dynamic) break
      const name = path.basename(word.text)
      if (word.text === "function") i += 2
      else if (CommitHygiene.KEYWORDS.has(word.text)) i += 1
      else if (CommitHygiene.WRAPPERS.has(name)) {
        const from = i + 1
        i = CommitHygiene.skipOptions(words, from, CommitHygiene.WRAPPERS.get(name))
        if (name === "xargs") piped = true
        const texts = name === "env" ? CommitHygiene.splitStrings(words.slice(from, i)) : []
        if (texts.length > 0) {
          const rest = words
            .slice(i)
            .map((made) => (made.dynamic ? made.text : CommitHygiene.quoted(made.text)))
          scripts.push([...texts, ...rest].join(" "))
          i = words.length
        }
      } else break
    }
    if (words[i] === undefined) {
      if (scripts.length === 0) return null
      return {
        name: "env",
        args: [],
        piped,
        dynamic: false,
        scripts,
        word: null,
        head: null,
        assigns,
      }
    }
    const head = words[i]
    const plain = !head.dynamic && /^=[\w.+-]+$/.test(head.text) ? head.text.slice(1) : head.text
    let base = path.basename(plain)
    if (!head.dynamic && head.glob && CommitHygiene.globMatches(base, "git")) base = "git"
    const dynamic = head.dynamic && !/^[\w.+-]+$/.test(base)
    const made = {
      name: dynamic ? "" : base,
      args: words.slice(i + 1),
      piped,
      dynamic,
      head,
      assigns,
    }
    if (scripts.length > 0) made.scripts = scripts
    if (!head.dynamic && head.text.includes("/")) made.word = head
    return made
  }

  static globMatches(glob, name) {
    let source = ""
    for (let i = 0; i < glob.length; i += 1) {
      const char = glob[i]
      const end = char === "[" ? glob.indexOf("]", i + 2) : -1
      if (char === "*") source += ".*"
      else if (char === "?") source += "."
      else if (end !== -1) {
        const body = glob.slice(i + 1, end).replace(/\\/g, "\\\\")
        source += `[${body.startsWith("!") ? `^${body.slice(1)}` : body}]`
        i = end
      } else source += CommitHygiene.escapeRegExp(char)
    }
    try {
      return new RegExp(`^${source}$`).test(name)
    } catch {
      return false
    }
  }

  static braces(word) {
    if (!word.dynamic || word.refs !== undefined) return [word]
    const match = /^([^{}$`]*)\{([^{}$`]*,[^{}$`]*)\}([^{}$`]*)$/.exec(word.text)
    if (match === null) return [word]
    return match[2].split(",").map((part) => {
      const text = match[1] + part + match[3]
      return { text, dynamic: false, glob: /[*?[]/.test(text) }
    })
  }

  static splitCommandLine(value) {
    const words = []
    let word = null
    let quote = null
    for (let i = 0; i < value.length; i += 1) {
      const char = value[i]
      if (quote !== null) {
        if (char === quote) quote = null
        else if (char === "\\" && quote === '"' && i + 1 < value.length) {
          i += 1
          word += value[i]
        } else word += char
      } else if (char === "'" || char === '"') {
        quote = char
        word ??= ""
      } else if (char === "\\" && i + 1 < value.length) {
        i += 1
        word = (word ?? "") + value[i]
      } else if (/\s/.test(char)) {
        if (word !== null) words.push(word)
        word = null
      } else word = (word ?? "") + char
    }
    if (word !== null) words.push(word)
    return words
  }

  static splitStrings(options) {
    const texts = []
    for (let i = 0; i < options.length; i += 1) {
      const text = options[i].text
      if (text === "--split-string" || /^-[A-Za-z]*S$/.test(text)) {
        if (options[i + 1] !== undefined) texts.push(options[i + 1].text)
        i += 1
      } else if (text.startsWith("--split-string=")) texts.push(text.slice(15))
      else if (/^-[A-Za-z]*S./.test(text)) texts.push(text.slice(text.indexOf("S") + 1))
    }
    return texts
  }

  static gitInvocation(args) {
    let i = 0
    const dirs = []
    const configs = []
    let repath = false
    while (i < args.length && args[i].text.startsWith("-")) {
      const option = args[i].text
      if (option === "-C") {
        if (args[i + 1] !== undefined) dirs.push(args[i + 1])
        i += 2
      } else if (option === "-c" || option === "--config-env") {
        const value = args[i + 1]
        if (value !== undefined) configs.push({ ...value, env: option !== "-c" })
        i += 2
      } else if (option.startsWith("--config-env=")) {
        configs.push({ ...args[i], text: option.slice(13), env: true })
        i += 1
      } else {
        if (option.startsWith("--exec-path=")) repath = true
        i += CommitHygiene.GIT_VALUE_OPTIONS.has(option) ? 2 : 1
      }
    }
    const sub = args[i]
    if (sub === undefined) return null
    const made = { dirs, configs, at: i, sub: sub.dynamic ? "" : sub.text, args: args.slice(i + 1) }
    if (repath) made.repath = true
    return made
  }

  static isLong(text, name) {
    const base = text.split("=")[0]
    return base.length > 2 && name.startsWith(base)
  }

  static broadSpec(text) {
    const body = text.replace(/^:\([^)]*\)/, "").replace(/^:\/:?/, "")
    const segments = body.split("/").filter((segment) => segment !== "" && segment !== ".")
    return segments.every((segment) => segment === ".." || /^(\[[^\]]*\]|[*?.])+$/.test(segment))
  }

  static isExclusion(text) {
    return /^:[!^]/.test(text) || /^:\([^)]*exclude[^)]*\)/.test(text)
  }

  static addRequest(args, piped = false) {
    const supplier = piped === true ? "xargs" : piped
    const request = {
      broad: null,
      dryRun: false,
      force: false,
      update: false,
      paths: [],
      unknown: supplier ? `its paths come from ${supplier}` : null,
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
        const removal = text.length > 5 && CommitHygiene.isLong(text, "--no-ignore-removal")
        if (CommitHygiene.isLong(text, "--all") || removal) flag = "--all"
        else if (CommitHygiene.isLong(text, "--update")) flag = text
        else if (CommitHygiene.isLong(text, "--no-dry-run")) request.dryRun = false
        else if (CommitHygiene.isLong(text, "--dry-run")) request.dryRun = true
        else if (CommitHygiene.isLong(text, "--force")) request.force = true
        else if (
          ["--interactive", "--patch", "--edit"].some((name) => CommitHygiene.isLong(text, name))
        )
          interactive = true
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
    const fed = supplier === "xargs" && request.update
    if (flag !== null && !named && !fed) request.broad = flag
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
    const request = { all: false, include: false, paths: [] }
    let pathspecs = false
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]
      const text = arg.text
      if (pathspecs || !text.startsWith("-") || text === "-") {
        request.paths.push(arg)
      } else if (text === "--") {
        pathspecs = true
      } else if (text.startsWith("--")) {
        const whole = ["--all", "--patch", "--interactive"]
        if (whole.some((name) => CommitHygiene.isLong(text, name))) request.all = true
        if (text.startsWith("--pathspec-f")) request.all = true
        if (CommitHygiene.isLong(text, "--include")) request.include = true
        if (
          !text.includes("=") &&
          CommitHygiene.LONG_VALUE_FLAGS.some((name) => CommitHygiene.isLong(text, name))
        ) {
          i += 1
        }
      } else {
        const flags = text.slice(1)
        for (let j = 0; j < flags.length; j += 1) {
          const flag = flags[j]
          if (flag === "a" || flag === "p") request.all = true
          if (flag === "i") request.include = true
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
    if (Date.now() - CommitHygiene.started > CommitHygiene.MAX_MS) {
      throw new Error(CommitHygiene.SLOW)
    }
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
    const sample = /\.(example|sample|template|dist|defaults)$/.test(lower)
    const code = /\.(d\.ts|ts|tsx|js|jsx|mjs|cjs|md)$/.test(lower)
    if (
      lower === ".env" ||
      lower === ".envrc" ||
      (lower.startsWith(".env.") && !sample && !/\.(d\.ts|md|mdx)$/.test(lower))
    ) {
      return "environment file"
    }
    if (lower.endsWith(".pem")) return "PEM key or certificate"
    if (lower.endsWith(".key")) return "key file"
    if (/^credentials.*\.json$/.test(lower) && !/\.(example|sample|template)\.json$/.test(lower)) {
      return "credentials file"
    }
    if (/^id_(rsa|dsa|ecdsa|ed25519)/.test(lower) && !lower.endsWith(".pub") && !code) {
      return "SSH private key"
    }
    if (lower === ".npmrc") {
      const content = read(file) ?? ""
      const tokens = content.matchAll(/(?:_authToken|_auth|_password)\s*=\s*(.*)$/gm)
      for (const [, value] of tokens) {
        if (!/^["']?(\$\{?[A-Za-z_][A-Za-z0-9_]*\}?)?["']?\s*$/.test(value)) {
          return ".npmrc with a registry token"
        }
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
    const text = CommitHygiene.diskText(path.join(root, CommitHygiene.CONFIG_FILE))
    if (text === null) return CommitHygiene.DEFAULT_BLOCKED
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
      ["diff-files", "--name-only", "-z", "--diff-filter=ACMR", "--", ...specs],
      dir,
    )
    return output === null ? null : CommitHygiene.nameList(output)
  }

  static readWorking(top, file) {
    return CommitHygiene.diskText(path.join(top, file))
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
    const only =
      named.length > 0 &&
      !everything &&
      !request.include &&
      request.paths.every((word) => {
        const kind = CommitHygiene.pathKind(path.resolve(base, word.text), word)
        return kind === "file" || kind === "missing"
      })
    if (only) problem = null
    const direct = !only
      ? []
      : named.map((text) =>
          path
            .relative(top, CommitHygiene.anchored(path.resolve(base, text)))
            .split(path.sep)
            .join("/"),
        )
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
      { files: [...tracked, ...direct], read: working, note: "" },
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

  static directoryMessage(linked = false) {
    const cause = linked
      ? "because this command makes a link (ln) first and the path may pass through it."
      : "because its directory comes from a shell expansion."
    return [
      "Commit refused by ts-house-rules commit hygiene: the hook cannot tell which repository",
      `this git commit runs in, ${cause}`,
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

  static variable(name, scope, context) {
    if (/^[0-9]+$/.test(name)) {
      const arg = scope.args === undefined || scope.args === null ? null : scope.args[name - 1]
      if (arg === null) return null
      if (arg === undefined) return ""
      return arg.dynamic ? null : arg.text
    }
    if (context.poisoned.has(name)) return null
    if (scope.vars.has(name)) return scope.vars.get(name)
    if (name === "PWD") return scope.known ? scope.dir : null
    if (name === "HOME") return os.homedir()
    return null
  }

  static resolved(word, scope, context) {
    if (!word.dynamic || word.refs === undefined) return [word]
    let text = ""
    let from = 0
    let glob = word.glob
    const whole = word.refs.length === 1 && word.refs[0].raw === word.text
    for (const ref of word.refs) {
      if (ref.name === "@" || ref.name === "*") {
        if (!whole || scope.args === undefined || scope.args === null) return [word]
        return scope.args.map((arg) => ({ ...arg }))
      }
      const value = CommitHygiene.variable(ref.name, scope, context)
      if (value === null) return [word]
      if (!ref.quoted && context.ifs) return [word]
      if (!ref.quoted && /\s/.test(value)) {
        if (!whole) return [word]
        const parts = value.split(/\s+/).filter((part) => part.length > 0)
        return parts.map((part) => ({ text: part, dynamic: false, glob: /[*?[]/.test(part) }))
      }
      if (!ref.quoted && /[*?[]/.test(value)) glob = true
      text += word.text.slice(from, ref.at) + value
      from = ref.at + ref.raw.length
    }
    text += word.text.slice(from)
    if (whole && text.length === 0 && !word.refs[0].quoted) return []
    return [{ text, dynamic: false, glob }]
  }

  static assign(word, certain, scope, context) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=([^]*)$/.exec(word.text)
    if (match === null) return false
    const [, name, plus, value] = match
    CommitHygiene.noteName(name, value, context)
    if (name === "IFS") context.ifs = true
    const here =
      word.dynamic && plus === ""
        ? CommitHygiene.expand({ text: value, dynamic: true }, scope, context)
        : null
    const known = certain && plus === "" && (!word.dynamic || here !== null)
    if (scope.vars.has(name) || !known) context.poisoned.add(name)
    scope.vars.set(name, known ? (here ?? value) : null)
    return true
  }

  static noteName(name, value, context) {
    if (CommitHygiene.CONFIG_ENV.test(name)) context.reconfigured = name
    if (CommitHygiene.STARTUP_ENV.test(name)) context.startup = name
    if (CommitHygiene.holds(value)) context.held = `the variable ${name}`
  }

  static forget(names, scope, context) {
    for (const name of names) {
      context.poisoned.add(name)
      scope.vars.set(name, null)
    }
  }

  static forgetAll(scope, context) {
    CommitHygiene.forget([...scope.vars.keys(), "HOME", "PWD"], scope, context)
  }

  static noteVariables(step, name, args, scope, context) {
    const certain = step.lead === undefined && context.nest === 0
    const plain = args.filter((arg) => arg.dynamic || !arg.text.startsWith("-"))
    const texts = plain.map((arg) => arg.text)
    if (CommitHygiene.DECLARERS.has(name)) {
      for (const arg of plain) CommitHygiene.assign(arg, certain, scope, context)
    } else if (name === "set") {
      const at = args.findIndex((arg) => !arg.dynamic && arg.text === "--")
      if (at !== -1) scope.args = certain ? args.slice(at + 1) : null
    } else if (name === "shift") scope.args = null
    else if (name === "read" || name === "unset") CommitHygiene.forget(texts, scope, context)
    else if (name === "for" || name === "select") {
      CommitHygiene.forget(texts.slice(0, 1), scope, context)
    } else if (name === "getopts") CommitHygiene.forget(texts.slice(1, 2), scope, context)
    else if (name === "mapfile" || name === "readarray") {
      CommitHygiene.forget(texts.slice(-1), scope, context)
    } else if (name === "printf") {
      const at = args.findIndex((arg) => arg.text === "-v")
      if (at !== -1 && args[at + 1] !== undefined) {
        CommitHygiene.forget([args[at + 1].text], scope, context)
      }
    } else if (name === "let") CommitHygiene.forgetAll(scope, context)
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
    if (context.linked) scope.known = false
    scope.previous = here
  }

  static shellMode(args) {
    let command = false
    let stdin = false
    let parse = false
    let startup = false
    let i = 0
    while (i < args.length) {
      const text = args[i].text
      if (args[i].dynamic || !/^[-+]./.test(text)) break
      i += 1
      if (text === "--") break
      if (text.startsWith("--")) {
        if (text === "--rcfile" || text === "--init-file") {
          i += 1
          startup = true
        }
        continue
      }
      if (text.startsWith("-") && text.includes("c")) command = true
      if (text.startsWith("-") && text.includes("s")) stdin = true
      if (text.startsWith("-") && text.includes("n")) parse = true
      if (/[oO]$/.test(text)) i += 1
    }
    const word = args[i] ?? null
    const rest = args.slice(i + 1)
    if (parse) return { kind: "none", word: null, rest: [], startup: false }
    if (command) return { kind: "command", word, rest: rest.slice(1), startup }
    if (stdin || word === null || (!word.dynamic && word.text === "-")) {
      return { kind: "stdin", word: null, rest: null, startup }
    }
    return { kind: "file", word, rest, startup }
  }

  static outputText(step, scope = null, context = null) {
    const invocation = CommitHygiene.invocation(step.words)
    if (invocation === null) {
      if (step.words.length > 0 || step.source === undefined || scope === null) return null
      return CommitHygiene.scriptFile(step.source, scope, context)
    }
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
          const value = values[used - 1] ?? ""
          return match.endsWith("b") ? CommitHygiene.ansiC(value) : value
        })
        if (used === before) break
      } while (used < values.length)
      return output
    }
    if (invocation.name === "cat") {
      const files = invocation.args.filter((arg) => arg.dynamic || arg.text !== "--")
      if (files.every((arg) => !arg.dynamic && arg.text === "-")) {
        return CommitHygiene.inputText(step, scope, context)
      }
      if (files.length !== 1 || scope === null) return null
      return CommitHygiene.scriptFile(files[0], scope, context)
    }
    if (invocation.name === "tee") return CommitHygiene.inputText(step, scope, context)
    return null
  }

  static inputText(step, scope = null, context = null) {
    if (step.input !== null && step.input !== undefined) return step.input.text
    if (step.source !== undefined && scope !== null) {
      return CommitHygiene.scriptFile(step.source, scope, context)
    }
    if (step.feeder === null || step.feeder === undefined) return null
    return CommitHygiene.outputText(step.feeder, scope, context)
  }

  static producedText(word, scope = null, context = null) {
    if (!word.dynamic || !/^[<$]\(/.test(word.text)) return null
    const state = { text: `$${word.text.slice(1)}`, at: 0, steps: [], heredocs: [], level: 0 }
    CommitHygiene.scanDollar(state, CommitHygiene.blank(), true)
    if (state.at < state.text.length) return null
    const texts = state.steps
      .filter((made) => made.kind === "command")
      .map((made) => CommitHygiene.outputText(made, scope, context))
    return texts.length === 0 || texts.includes(null) ? null : texts.join("")
  }

  static fileText(step, file, scope = null, context = null) {
    if (CommitHygiene.STDIN_FILES.has(file.text))
      return CommitHygiene.stdinText(step, scope, context)
    const produced = CommitHygiene.producedText(file, scope, context)
    if (produced !== null || scope === null) return produced
    return CommitHygiene.scriptFile(file, scope, context)
  }

  static stdinText(step, scope = null, context = null) {
    const text = CommitHygiene.inputText(step, scope, context)
    const fed = step.feeder !== null && step.feeder !== undefined
    if (text === null && context !== null && (fed || step.source !== undefined)) {
      context.unread ??= "a script that comes through a pipe"
      for (let from = step.feeder; from !== null && from !== undefined; from = from.feeder) {
        const fed = from.words.map((word) => word.text).join(" ")
        if (CommitHygiene.DECODES.test(fed)) context.encoded = true
      }
    }
    return text
  }

  static shellText(step, mode, scope = null, context = null) {
    if (mode.kind === "none") return ""
    if (mode.kind === "stdin") return CommitHygiene.stdinText(step, scope, context)
    if (mode.kind === "file") return CommitHygiene.fileText(step, mode.word, scope, context)
    if (mode.word === null) return null
    return CommitHygiene.producedText(mode.word, scope, context) ?? mode.word.text
  }

  static diskText(file) {
    try {
      const stat = statSync(file)
      if (!stat.isFile() || stat.size > CommitHygiene.SCRIPT_MAX) return null
      const text = readFileSync(file, "utf8")
      return text.includes("\0") ? null : text
    } catch {
      return null
    }
  }

  static isFile(file) {
    try {
      return statSync(file).isFile()
    } catch {
      return false
    }
  }

  static committed(file, text) {
    const spec = `HEAD:./${path.basename(file)}`
    return CommitHygiene.runGit(["cat-file", "blob", spec], path.dirname(file)) === text
  }

  static place(word, scope) {
    if (word.dynamic || !(scope.known || path.isAbsolute(word.text))) return null
    const base = CommitHygiene.realpath(scope.dir) ?? scope.dir
    return CommitHygiene.anchored(path.resolve(base, word.text))
  }

  static scriptFile(word, scope, context) {
    const file = word.glob ? null : CommitHygiene.place(word, scope)
    if (file === null) {
      context.unread ??= `the file ${word.text}`
      return null
    }
    const made = context.written.get(file)
    let text = null
    if (context.decoded.has(file)) context.encoded = true
    if (made === undefined) {
      if (!CommitHygiene.isFile(file)) context.unread ??= `the file ${word.text}`
      text = CommitHygiene.diskText(file)
      if (text === null) return null
      if (!CommitHygiene.mentionsGit(text) && !CommitHygiene.RUNS_FILES.test(text)) return null
      if (CommitHygiene.committed(file, text)) return null
    } else {
      const before =
        made.from === null || !existsSync(made.from) ? "" : CommitHygiene.diskText(made.from)
      if (made.unknown || before === null) context.unread ??= `the file ${word.text}`
      text = (before ?? "") + made.text
    }
    context.opened = word.text
    return text
  }

  static noteWritten(step, name, args, scope, context) {
    const put = (word, text, append) => {
      const file = CommitHygiene.place(word, scope)
      if (file === null) return
      if (CommitHygiene.CONFIG_FILE_PATH.test(file)) context.reconfigured = word.text
      const old = context.written.get(file)
      const unknown = text === null
      const piece = text ?? ""
      if (!append) context.written.set(file, { text: piece, from: null, unknown })
      else if (old === undefined) context.written.set(file, { text: piece, from: file, unknown })
      else {
        const joined = { text: old.text + piece, from: old.from, unknown: old.unknown || unknown }
        context.written.set(file, joined)
      }
    }
    if (step.outputs.length > 0) {
      const text = step.words.length === 0 ? null : CommitHygiene.outputText(step, scope, context)
      for (const word of step.outputs) put(word, text, word.append === true)
    }
    if (name === "tee") {
      const append = args.some((arg) => arg.text === "-a" || arg.text === "--append")
      const text = CommitHygiene.inputText(step, scope, context)
      for (const word of CommitHygiene.creations(name, args)) put(word, text, append)
    }
    if (name === "dd") {
      const target = args.find((arg) => !arg.dynamic && arg.text.startsWith("of="))
      if (target !== undefined) {
        const word = { text: target.text.slice(3), dynamic: false, glob: false }
        put(word, CommitHygiene.inputText(step, scope, context), false)
      }
    }
    if (name === "ln") context.linked = true
    if (name === "cp" || name === "mv" || name === "ln" || name === "install") {
      const valued = name === "install" ? ["-m", "-o", "-g"] : []
      const operands = args.filter(
        (arg, at) =>
          (arg.dynamic || !arg.text.startsWith("-")) && !valued.includes(args[at - 1]?.text),
      )
      if (operands.length !== 2) return
      if (!operands[0].dynamic && CommitHygiene.STDIN_FILES.has(operands[0].text)) {
        put(operands[1], CommitHygiene.inputText(step, scope, context), false)
        return
      }
      const from = CommitHygiene.place(operands[0], scope)
      const to = CommitHygiene.place(operands[1], scope)
      if (from === null || to === null) return
      const into = CommitHygiene.pathKind(to, operands[1]) === "folder"
      const target = into ? path.join(to, path.basename(from)) : to
      if (CommitHygiene.CONFIG_FILE_PATH.test(target)) context.reconfigured = operands[1].text
      context.written.set(target, context.written.get(from) ?? { text: "", from, unknown: false })
      return
    }
    if (name === "" || name === "tee" || name === "dd" || name === "git") return
    const reads =
      CommitHygiene.INERT.has(name) ||
      CommitHygiene.SHELLS.has(name) ||
      ["chmod", "chown", "touch", "source", ".", "eval"].includes(name)
    const spec = CommitHygiene.interpreter(name)
    if (reads || (spec !== null && CommitHygiene.inlineCode(spec, args).codes.length === 0)) return
    for (const arg of args) {
      const file = arg.dynamic || arg.glob ? null : CommitHygiene.place(arg, scope)
      const made = file === null ? undefined : context.written.get(file)
      if (made !== undefined) made.unknown = true
    }
  }

  static scriptText(step, name, args, scope = null, context = null) {
    if (CommitHygiene.SHELLS.has(name)) {
      const mode = CommitHygiene.shellMode(args)
      const text = CommitHygiene.shellText(step, mode, scope, context)
      if (context !== null && (mode.startup || context.startup !== null)) {
        context.unread ??= "a shell that reads a startup file"
      }
      return text === null ? null : { text, own: false, args: mode.rest }
    }
    if (CommitHygiene.OTHER_RUNNERS.has(name)) {
      const file = args.find((arg) => arg.dynamic || !arg.text.startsWith("-"))
      const text =
        file === undefined
          ? CommitHygiene.stdinText(step, scope, context)
          : CommitHygiene.fileText(step, file, scope, context)
      return text === null ? null : { text, own: false, args: null }
    }
    if (name === "at" || name === "batch") {
      const text = CommitHygiene.stdinText(step, scope, context)
      return text === null ? null : { text, own: false, args: null }
    }
    if (name === "eval") {
      const texts = args.map((arg) => CommitHygiene.producedText(arg, scope, context) ?? arg.text)
      return { text: texts.join(" "), own: true }
    }
    if (name === "source" || name === ".") {
      const file = args.find((arg) => arg.text !== "--")
      const text = file === undefined ? null : CommitHygiene.fileText(step, file, scope, context)
      return text === null ? null : { text, own: true }
    }
    if (name === "trap") {
      const rest = args.length > 0 && args[0].text === "--" ? args.slice(1) : args
      if (rest.length < 2 || /^-[lp]?$/.test(rest[0].text)) return null
      if (context !== null) context.deferred.push(rest[0].text)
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

  static quoted(text) {
    return `'${text.replace(/'/g, "'\\''")}'`
  }

  static aliasValue(git, dir, known, context) {
    const name = git.sub.toLowerCase()
    const key = `alias.${name}`
    for (let i = git.configs.length - 1; i >= 0; i -= 1) {
      const config = git.configs[i]
      const lower = config.text.toLowerCase()
      const cut = lower.indexOf("=")
      const head = cut === -1 ? lower : lower.slice(0, cut)
      if (head === key) {
        return config.dynamic || config.env || cut === -1 ? null : config.text.slice(cut + 1)
      }
      if (/^include(if)?\./.test(head)) return null
      if (config.dynamic && !/^[a-z0-9.-]+=/.test(lower)) return null
    }
    if (context.aliases.has(name)) return context.aliases.get(name)
    if (!known || !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(git.sub)) return undefined
    let cwd = dir
    while (!existsSync(cwd) && path.dirname(cwd) !== cwd) cwd = path.dirname(cwd)
    const cached = `${cwd}\0${git.sub}`
    if (!context.lookups.has(cached)) {
      const wanted = git.sub.includes(".") ? `alias.${git.sub}` : key
      const output = CommitHygiene.runGit(["config", "--get", wanted], cwd)
      context.lookups.set(cached, output === null ? undefined : output.replace(/\n$/, ""))
    }
    return context.lookups.get(cached)
  }

  static noteAlias(args, dir, known, scopes, context) {
    const valued = [
      "-f",
      "--file",
      "--blob",
      "--type",
      "--default",
      "--comment",
      "--value",
      "--url",
    ]
    const operands = []
    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i]
      if (arg.dynamic || !arg.text.startsWith("-")) operands.push(arg)
      else if (valued.includes(arg.text)) i += 1
    }
    if (operands.length > 0 && !operands[0].dynamic && operands[0].text === "set") operands.shift()
    const [key, value] = operands
    if (key === undefined || value === undefined) return null
    if (key.dynamic) {
      context.reconfigured = "git config"
      return null
    }
    const match = /^alias\.(.+)$/i.exec(key.text)
    if (match !== null) {
      context.aliases.set(match[1].toLowerCase(), value.dynamic ? null : value.text)
      return null
    }
    const text = value.dynamic ? `${key.text}=$X` : `${key.text}=${value.text}`
    return CommitHygiene.configDenial({ ...value, text, env: false }, dir, known, scopes, context)
  }

  static configDenial(config, dir, known, scopes, context) {
    if (config.env) return null
    const cut = config.text.indexOf("=")
    if (cut === -1) return null
    const key = config.text.slice(0, cut).toLowerCase()
    const value = config.text.slice(cut + 1)
    if (/^include(if\..*)?\.path$/.test(key)) context.reconfigured = key
    if (key === "help.autocorrect") context.autocorrect = config.dynamic ? "1" : value
    if (key === "core.hookspath") {
      if (config.dynamic || !known) context.hooked = "core.hooksPath"
      else {
        const base = CommitHygiene.realpath(dir) ?? dir
        context.hookDirs.add(CommitHygiene.anchored(path.resolve(base, value)))
      }
      return null
    }
    if (key.startsWith("alias.") && !config.dynamic) context.aliases.set(key.slice(6), value)
    if (config.dynamic || key.startsWith("alias.")) return null
    if (!CommitHygiene.holds(value)) return null
    return CommitHygiene.walkText(value.replace(/^!/, ""), scopes, context)
  }

  static autocorrects(git, dir, context) {
    if (context.autocorrect === undefined) {
      let cwd = dir
      while (!existsSync(cwd) && path.dirname(cwd) !== cwd) cwd = path.dirname(cwd)
      const output = CommitHygiene.runGit(["config", "--get", "help.autocorrect"], cwd)
      context.autocorrect = output === null ? "" : output.trim()
    }
    if (/^(0|never|false|off|no|show|prompt|)$/i.test(context.autocorrect.trim())) return false
    return !CommitHygiene.onPath(git.sub)
  }

  static onPath(sub) {
    const folders = (process.env.PATH ?? "").split(path.delimiter)
    return folders.some((folder) => folder !== "" && existsSync(path.join(folder, `git-${sub}`)))
  }

  static externalDenial(git, scopes, context) {
    for (const [file, made] of context.written) {
      if (path.basename(file) !== `git-${git.sub}`) continue
      if (made.unknown) context.unread ??= `the file ${path.basename(file)}`
      return CommitHygiene.fileDenial(made.text, file, scopes, context)
    }
    return null
  }

  static execDenial(step, args, scopes, context) {
    for (const arg of args) {
      if (arg.dynamic) continue
      const cut = arg.text.startsWith("--") ? arg.text.indexOf("=") : -1
      const text = cut === -1 ? arg.text : arg.text.slice(cut + 1)
      if (!/\s/.test(text) || !CommitHygiene.mentionsGit(text)) continue
      const denial = CommitHygiene.walkText(text, scopes, context)
      if (denial !== null) return denial
    }
    return CommitHygiene.carried(step, "git", args, scopes, context)
  }

  static hookDenial(scopes, context) {
    if (context.hooked !== null) {
      const problem = `it sets ${context.hooked}, and the hook that names runs inside git commit`
      return { deny: true, reason: CommitHygiene.literalMessage(problem) }
    }
    for (const [file, made] of context.written) {
      const hook = CommitHygiene.HOOK_FILE.test(file) || context.hookDirs.has(path.dirname(file))
      if (!hook) continue
      if (made.unknown) {
        const problem =
          `it writes the git hook ${path.basename(file)}, which runs inside git commit, ` +
          "with text the hook cannot read"
        return { deny: true, reason: CommitHygiene.literalMessage(problem) }
      }
      const denial = CommitHygiene.fileDenial(made.text, file, scopes, context)
      if (denial !== null) return denial
    }
    return null
  }

  static physical(base, text) {
    let dir = path.isAbsolute(text) ? path.parse(text).root : base
    for (const part of text.split("/")) {
      if (part === "" || part === ".") continue
      if (part === "..") dir = path.dirname(CommitHygiene.realpath(dir) ?? dir)
      else dir = path.join(dir, part)
    }
    return dir
  }

  static aliasStep(step, invocation, git, value, place, scopes, context, depth) {
    if (depth >= 8) {
      const problem = `git ${git.sub} is an alias that leads back to itself`
      return { deny: true, reason: CommitHygiene.literalMessage(problem) }
    }
    if (value.startsWith("!")) {
      const scope = scopes[scopes.length - 1]
      const rest = git.args.map((arg) => (arg.dynamic ? arg.text : CommitHygiene.quoted(arg.text)))
      const top = place.known ? CommitHygiene.topOf(place.dir, context) : null
      scopes.push({
        ...scope,
        dir: top ?? place.dir,
        known: place.known,
        stack: [...scope.stack],
        vars: new Map(scope.vars),
      })
      const text = `${value.slice(1)} ${rest.join(" ")}`
      const denial = CommitHygiene.walkText(text, scopes, context, true, git.args)
      scopes.pop()
      return denial
    }
    const parts = CommitHygiene.splitCommandLine(value)
    if (parts.length === 0) return null
    const words = parts.map((text) => ({ text, dynamic: false, glob: false }))
    const before = invocation.args.slice(0, git.at)
    const args = [...before, ...words, ...invocation.args.slice(git.at + 1)]
    return CommitHygiene.gitStep(step, { ...invocation, args }, scopes, context, depth + 1)
  }

  static gitStep(step, invocation, scopes, context, depth = 0) {
    const scope = scopes[scopes.length - 1]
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
    if (git.repath) context.reconfigured = "--exec-path"
    let dir = scope.dir
    let known = scope.known
    for (const next of git.dirs) {
      const text = CommitHygiene.expand(next, scope, context)
      if (text === null) known = false
      else if (path.isAbsolute(text)) known = true
      dir = CommitHygiene.physical(dir, text ?? next.text)
    }
    if (context.linked && git.dirs.length > 0) known = false
    for (const config of git.configs) {
      const denial = CommitHygiene.configDenial(config, dir, known, scopes, context)
      if (denial !== null) return denial
    }
    const listed = CommitHygiene.GIT_COMMANDS.has(git.sub)
    if (!listed || CommitHygiene.ALIASABLE.has(git.sub)) {
      const value = CommitHygiene.aliasValue(git, dir, known, context)
      if (value === null) {
        const problem = `git ${git.sub} is an alias that this command defines in a way the hook cannot read`
        return { deny: true, reason: CommitHygiene.literalMessage(problem) }
      }
      if (value !== undefined) {
        const place = { dir, known }
        return CommitHygiene.aliasStep(step, invocation, git, value, place, scopes, context, depth)
      }
    }
    if (!listed) {
      const external = CommitHygiene.externalDenial(git, scopes, context)
      if (external !== null) return external
      const moved = /^(PATH|GIT_EXEC_PATH|--exec-path)$/.test(context.reconfigured ?? "")
      if (context.reconfigured !== null && (moved || !CommitHygiene.onPath(git.sub))) {
        const problem =
          `git ${git.sub} is not a git command, and this command changes git's configuration ` +
          `(${context.reconfigured}), which can define it as an alias`
        return { deny: true, reason: CommitHygiene.literalMessage(problem) }
      }
      if (CommitHygiene.autocorrects(git, dir, context)) {
        const problem =
          `git ${git.sub} is not a git command, and help.autocorrect makes git run the ` +
          "nearest one instead"
        return { deny: true, reason: CommitHygiene.literalMessage(problem) }
      }
    }
    const args = git.args.map((arg) => CommitHygiene.settle(arg, scope, context))
    if (git.sub === "config") {
      const denial = CommitHygiene.noteAlias(args, dir, known, scopes, context)
      if (denial !== null) return denial
    }
    if (CommitHygiene.EXEC_SUBS.has(git.sub)) {
      const denial = CommitHygiene.execDenial(step, args, scopes, context)
      if (denial !== null) return denial
    }
    if (git.sub === "add" || git.sub === "stage") {
      const literal = (text) => ({ text, dynamic: false, glob: /[*?[]/.test(text) })
      const given = git.args.flatMap((arg, at) => {
        const made = arg.dynamic ? CommitHygiene.producedText(arg, scope, context) : null
        if (made === null || /[$`]/.test(made)) return [args[at]]
        return made.split(/\s+/).filter(Boolean).map(literal)
      })
      const fed = invocation.piped ? CommitHygiene.inputText(step, scope, context) : null
      if (fed !== null) given.push(...fed.split(/\s+/).filter(Boolean).map(literal))
      const supplier =
        fed !== null ? false : invocation.piped ? true : (invocation.supplier ?? false)
      const add = CommitHygiene.addRequest(given, supplier)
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
      const fed = args.some(
        (arg) => !arg.dynamic && /^(--stdin|--index-info|--again|-g)$/.test(arg.text),
      )
      const add = CommitHygiene.namedAdd(paths, dir, known, context)
      if (fed) add.unknown = "its paths come from standard input or from the index"
      if (paths.length > 0 || fed) context.pending.push(add)
    }
    if (git.sub !== "commit") {
      if (!CommitHygiene.READ_ONLY.has(git.sub) || step.writes) context.unstable = `git ${git.sub}`
      return null
    }
    context.unstable = "git commit"
    if (!known) return { deny: true, reason: CommitHygiene.directoryMessage(context.linked) }
    const hooked = CommitHygiene.hookDenial(scopes, context)
    if (hooked !== null) return hooked
    return CommitHygiene.commitDenial(dir, CommitHygiene.commitRequest(args), context)
  }

  static interpreter(name) {
    return CommitHygiene.INTERPRETERS.find((entry) => entry.pattern.test(name)) ?? null
  }

  static inlineCode(spec, args) {
    const found = { codes: [], files: [], stdin: false, module: null, loaded: [] }
    if (spec.verb !== null && args[0] !== undefined && args[0].text === spec.verb) {
      const code = args.slice(1).find((arg) => arg.dynamic || !arg.text.startsWith("-"))
      if (code !== undefined) found.codes.push(code.text)
      return found
    }
    const preload = spec.preload ?? []
    let main = false
    let i = args[0] !== undefined && !args[0].dynamic && args[0].text === "run" ? 1 : 0
    while (i < args.length) {
      const arg = args[i]
      const text = arg.text
      const value = args[i + 1]
      if (!arg.dynamic && spec.stop.includes(text)) {
        found.module = value === undefined ? "" : value.text
        found.loaded.push(...args.slice(i + 2).map((rest) => rest.text))
        return found
      }
      if (arg.dynamic || !text.startsWith("-") || text === "-" || text === "--") {
        const operand = text === "--" ? value : arg
        if (operand === undefined || found.codes.length > 0) break
        main = true
        if (spec.positional && found.files.length === 0) found.codes.push(operand.text)
        else if (!spec.positional && operand.text !== "-") found.files.push(operand)
        else main = spec.positional
        break
      }
      const attached = spec.attached === null ? null : spec.attached.exec(text)
      const near = /^-r(\.{0,2}\/.+)$/.exec(text)
      const names = spec.quotes && !spec.inline.test(text)
      const library = names && near === null ? /^-[rMm](.+)$/.exec(text) : null
      if (library !== null) found.loaded.push(library[1])
      if (names && text === "-r" && value !== undefined) found.loaded.push(value.text)
      if (spec.inline.test(text)) {
        if (value !== undefined) found.codes.push(value.text)
        i += 2
      } else if (spec.positional && (text === "-f" || text === "--file")) {
        if (value !== undefined) found.files.push(value)
        main = true
        i += 2
      } else if (preload.includes(text)) {
        if (value !== undefined && /^\.{0,2}\//.test(value.text)) found.files.push(value)
        i += 2
      } else if (spec.quotes && near !== null) {
        found.files.push({ text: near[1], dynamic: false, glob: false })
        i += 1
      } else if (attached !== null && !spec.values.includes(text)) {
        found.codes.push(attached[1])
        i += 1
      } else i += spec.values.includes(text) ? 2 : 1
    }
    found.stdin = found.codes.length === 0 && !main
    return found
  }

  static codeTokens(code, spec) {
    const comment = typeof spec === "string" ? spec : spec.comment
    const quotes = typeof spec !== "string" && spec.quotes
    const long = typeof spec !== "string" && spec.pattern.test("lua")
    const closers = { "(": ")", "{": "}", "[": "]", "<": ">" }
    const operator = (at) => {
      if (!quotes || /\w/.test(code[at - 1] ?? "")) return null
      return /^(q[qwx]?|%[wWqQxiI]?)([({[<|!/])/.exec(code.slice(at, at + 4))
    }
    const tokens = []
    let i = 0
    let fresh = true
    while (i < code.length) {
      const char = code[i]
      const quote = fresh ? operator(i) : null
      if (fresh && code.startsWith(comment, i)) {
        const end = code.indexOf("\n", i)
        i = end === -1 ? code.length : end
      } else if (quote !== null) {
        const close = closers[quote[2]] ?? quote[2]
        let text = ""
        let j = i + quote[0].length
        while (j < code.length && code[j] !== close) {
          if (code[j] === "\\" && j + 1 < code.length) j += 1
          text += code[j]
          j += 1
        }
        if (/^(qw|%[wWiI])$/.test(quote[1])) {
          const parts = text.split(/\s+/).filter((part) => part.length > 0)
          parts.forEach((part, at) => {
            if (at > 0) tokens.push({ kind: "mark", text: "," })
            tokens.push({ kind: "string", text: part })
          })
        } else tokens.push({ kind: "string", text })
        i = j + 1
        fresh = false
      } else if (long && code.startsWith("[[", i)) {
        const end = code.indexOf("]]", i)
        const stop = end === -1 ? code.length : end
        tokens.push({ kind: "string", text: code.slice(i + 2, stop) })
        i = stop + 2
        fresh = false
      } else if (char === '"' || char === "'" || char === "`") {
        const closer = char !== "`" && code.startsWith(char.repeat(3), i) ? char.repeat(3) : char
        let text = ""
        let j = i + closer.length
        while (j < code.length && !code.startsWith(closer, j)) {
          if (code[j] === "\\" && j + 1 < code.length) {
            const escaped = code[j + 1]
            text += escaped === "n" ? "\n" : escaped === "t" ? "\t" : escaped
            j += 2
          } else {
            text += code[j]
            j += 1
          }
        }
        tokens.push({ kind: "string", text })
        i = j + closer.length
        fresh = false
      } else if (/\s/.test(char)) {
        if (char === "\n") tokens.push({ kind: "mark", text: "\n" })
        fresh = true
        i += 1
      } else if ("[](){},;+".includes(char)) {
        tokens.push({ kind: "mark", text: char })
        fresh = char !== ")" && char !== "]"
        i += 1
      } else {
        let j = i
        while (j < code.length && !/[\s"'`[\](){},;+]/.test(code[j])) {
          if (j > i && operator(j) !== null) break
          j += 1
        }
        tokens.push({ kind: "other", text: code.slice(i, j) })
        fresh = j < code.length && operator(j) !== null
        i = j
      }
    }
    if (quotes) {
      const docs = /<<<?[~-]?(["']?)([A-Za-z_]\w*)\1[^\n]*\n([^]*?)\n[ \t]*\2(?=\s|$)/g
      for (const match of code.matchAll(docs)) {
        tokens.push({ kind: "mark", text: "\n" }, { kind: "string", text: match[3] })
      }
    }
    const folded = []
    for (const token of tokens) {
      const plus = folded[folded.length - 1]
      const left = folded[folded.length - 2]
      const joins = CommitHygiene.joiner(plus) && [".", "..", "&", "+"].includes(plus.text)
      if (token.kind === "string" && joins && left !== undefined && left.kind === "string") {
        folded.pop()
        folded[folded.length - 1] = { kind: "string", text: left.text + token.text }
      } else if (token.kind === "string" && plus !== undefined && plus.kind === "string") {
        folded[folded.length - 1] = { kind: "string", text: plus.text + token.text }
      } else folded.push(token)
    }
    return folded
  }

  static joiner(token) {
    if (token === undefined) return false
    if (token.kind === "mark") return token.text === "+"
    return token.kind === "other" && /(^&$|\.$)/.test(token.text)
  }

  static codeArguments(tokens, from) {
    const words = []
    let depth = 0
    let entered = false
    let i = from
    while (i < tokens.length) {
      const token = tokens[i]
      if (token.kind === "string") {
        words.push(CommitHygiene.quoted(token.text))
        i += 1
      } else if (token.kind === "other") {
        words.push("$X")
        i += 1
        while (
          i < tokens.length &&
          !(tokens[i].kind === "mark" && ",])};\n".includes(tokens[i].text))
        ) {
          i += 1
        }
      } else if (token.text === "," || token.text === "\n") i += 1
      else if (token.text === "[" || token.text === "(") {
        depth += 1
        entered = true
        i += 1
      } else if (token.text === "]" || token.text === ")") {
        depth -= 1
        if (depth < 0) break
        i += 1
        if (depth === 0 && entered) break
      } else break
    }
    return { words, end: i }
  }

  static codeCommands(code, spec) {
    const tokens = CommitHygiene.codeTokens(code, spec)
    const commands = []
    const slot = /\{[^{}]*\}|\$\{[^{}]*\}|#\{[^{}]*\}|\$[A-Za-z_]\w*|%s/g
    const built =
      /^\s*(\{[^{}]*\}|\$\{[^{}]*\}|#\{[^{}]*\}|\$[A-Za-z_]\w*|%s)\s+(add|stage|commit)\b/
    const mark = (token, text) =>
      token !== undefined && token.kind === "mark" && text.includes(token.text)
    let i = 0
    while (i < tokens.length) {
      const token = tokens[i]
      const at = i
      i += 1
      if (token.kind !== "string") continue
      const prior = tokens[at - 1]
      const lead = tokens[at - 2]
      const edge = (spot) => tokens[spot] === undefined || mark(tokens[spot], "[(,")
      const whole = (spot) =>
        tokens[spot] !== undefined && tokens[spot].kind === "string" && edge(spot - 1)
      const joined = CommitHygiene.joiner(prior)
      if (built.test(token.text)) {
        commands.push(token.text.replace(slot, "$X"))
        continue
      }
      if (joined && !CommitHygiene.mentionsGit(token.text)) {
        if (/^\s+(add|stage|commit)\b/.test(token.text)) commands.push(`$X${token.text}`)
        continue
      }
      const first = mark(prior, "[") && !(mark(lead, ",") && whole(at - 3))
      const later = mark(prior, ",") && lead !== undefined && !whole(at - 2)
      if ((first || later) && CommitHygiene.STAGING.has(token.text)) {
        const run = CommitHygiene.codeArguments(tokens, i)
        commands.push(["$X", token.text, ...run.words].join(" "))
        i = run.end
        continue
      }
      if (!CommitHygiene.mentionsGit(token.text)) continue
      const next = tokens[i]
      const after = tokens[i + 1]
      if (/^(\S*\/)?git$/.test(token.text.trim())) {
        const joins = mark(next, "+") && after !== undefined && after.kind === "other"
        if (mark(next, ",")) {
          const run = CommitHygiene.codeArguments(tokens, i)
          commands.push(["git", ...run.words].join(" "))
          i = run.end
        } else if (joins || (mark(next, "])") && mark(after, "+"))) commands.push("git $X")
        continue
      }
      let command = joined ? `$X${token.text}` : token.text
      for (;;) {
        const next = tokens[i]
        const after = tokens[i + 1]
        if (next === undefined) break
        if (next.kind === "string") {
          command += next.text
          i += 1
        } else if (next.kind === "mark" && next.text === "+" && after?.kind === "string") {
          command += after.text
          i += 2
        } else if ((next.kind === "mark" && next.text === "+") || /^[%.]/.test(next.text)) {
          command += "$X"
          break
        } else break
      }
      commands.push(command)
    }
    return commands
  }

  static walkCode(codes, spec, scopes, context, gated = true, staged = false) {
    const runs = typeof spec === "string" ? null : spec.runs
    const prose = context.prose
    context.prose = true
    let denial = null
    for (const code of codes) {
      if (denial !== null) break
      const active = runs === null || runs.test(code)
      denial = CommitHygiene.namedDenial(code, active, scopes, context)
      if (denial !== null || (gated && !active)) continue
      const literal = staged || /["'](add|stage|commit)["']/.test(code)
      for (const command of CommitHygiene.codeCommands(code, spec)) {
        if (command === "git $X" && !literal) continue
        denial = CommitHygiene.walkText(command, scopes, context)
        if (denial !== null) break
      }
    }
    context.prose = prose
    return denial
  }

  static LOADS =
    /\b(do|require|require_relative|require_once|load|source|import|include|include_once|run_path|run_module|execfile|dofile|loadfile|exec|eval)\b/

  static namedDenial(code, active, scopes, context) {
    for (const [file, made] of context.written) {
      const base = path.basename(file)
      const stem = CommitHygiene.escapeRegExp(base.replace(/\.[^.]+$/, ""))
      const name = new RegExp(`(^|[^\\w.-])${CommitHygiene.escapeRegExp(base)}($|[^\\w-])`)
      const imports =
        base.endsWith(".py") && new RegExp(`\\b(import|from)\\s+${stem}\\b`).test(code)
      const named = base.length > 2 && name.test(code)
      if ((!named && !imports) || context.walking.has(file)) continue
      const text = made.text
      if (named) made.unknown = true
      if (!imports && !active && !CommitHygiene.LOADS.test(code)) continue
      context.walking.add(file)
      const denial = CommitHygiene.fileDenial(text, file, scopes, context)
      context.walking.delete(file)
      if (denial !== null) return denial
    }
    return null
  }

  static codeDenial(step, spec, args, scopes, context) {
    const scope = scopes[scopes.length - 1]
    const found = CommitHygiene.inlineCode(spec, args)
    const codes = [...found.codes]
    const own = [...found.codes]
    for (const file of found.files) {
      const text = CommitHygiene.scriptFile(file, scope, context)
      if (text !== null) codes.push(text)
    }
    if (found.stdin) {
      const text = CommitHygiene.stdinText(step, scope, context)
      if (text !== null) codes.push(text)
      if (text !== null) own.push(text)
    }
    let unread = CommitHygiene.take(context)
    const stem = (name) => path.basename(name).replace(/\.[^.]+$/, "")
    const wanted = found.loaded.map((name) => stem(name.split("::").pop()))
    if (found.module !== null) wanted.push(found.module.split(".").pop())
    for (const [file, made] of context.written) {
      if (!wanted.includes(stem(file)) || !/\.\w+$/.test(file)) continue
      if (made.unknown) unread ??= `the file ${path.basename(file)}`
      codes.push(made.text)
    }
    for (const code of own) {
      if (!CommitHygiene.mentionsGit(code) && spec.runs.test(code)) {
        unread ??= "inline code that starts another program"
      }
    }
    const gated = !(scope.captured === true || step.pipes === true)
    const staged = args.some((arg) => !arg.dynamic && CommitHygiene.STAGING.has(arg.text))
    const denial = CommitHygiene.walkCode(codes, spec, scopes, context, gated, staged)
    context.unread = unread
    return denial
  }

  static fileDenial(text, file, scopes, context) {
    const program = CommitHygiene.shebang(text)
    const extension = /\.([A-Za-z]+)$/.exec(file)
    const byName = CommitHygiene.EXTENSIONS.get(
      extension === null ? "" : extension[1].toLowerCase(),
    )
    const named = program ?? byName ?? ""
    const spec = named === "" ? null : CommitHygiene.interpreter(named)
    if (spec === null) return CommitHygiene.walkText(text, scopes, context)
    return CommitHygiene.walkCode([text], spec, scopes, context)
  }

  static supplied(name, args, appends) {
    const holds = (word) => word !== null && word !== undefined && word.text.includes("{}")
    const spec = CommitHygiene.interpreter(name)
    if (spec !== null) {
      const found = CommitHygiene.inlineCode(spec, args)
      if (found.codes.some((code) => code.includes("{}")) || found.files.some(holds)) return true
      return appends && found.stdin
    }
    if (CommitHygiene.SHELLS.has(name)) {
      const mode = CommitHygiene.shellMode(args)
      if (mode.kind === "none") return false
      if (mode.kind === "command") return mode.word === null || holds(mode.word)
      return mode.kind === "file" ? holds(mode.word) : appends
    }
    const file = args.find((arg) => arg.dynamic || !arg.text.startsWith("-"))
    return file === undefined ? appends : holds(file)
  }

  static take(context) {
    const unread = context.unread
    context.unread = null
    return unread
  }

  static blind(context, unread) {
    if (unread === null || unread === undefined) return null
    if (context.held === null && !context.encoded) return null
    const problem = context.encoded
      ? `it runs ${unread}, which is decoded only when the command runs, so the hook cannot read it`
      : `it runs ${unread}, which the hook cannot read, and ${context.held} in this command ` +
        "holds a git add or a git commit"
    return { deny: true, reason: CommitHygiene.literalMessage(problem) }
  }

  static holds(text) {
    return CommitHygiene.STAGING_TEXT.test(text.replace(/\\[ntr]/g, " "))
  }

  static noteHeld(step, name, context) {
    const texts = step.words.map((word) => word.text)
    if (step.input !== null && step.input !== undefined) texts.push(step.input.text)
    if (!CommitHygiene.holds(texts.join(" "))) return
    context.held = name === "" ? "a word" : `the text given to ${name}`
  }

  static noteShellAlias(args, context) {
    for (const arg of args) {
      const match = arg.dynamic ? null : /^([^=\s-][^=\s]*)=([^]*)$/.exec(arg.text)
      if (match !== null) context.shellAliases.set(match[1], match[2])
    }
  }

  static define(steps, at, context) {
    const words = steps[at].words
    if (words.length === 0 || words[0].dynamic) return -1
    const opens = (n) => steps[n]?.kind === "open" && steps[n + 1]?.kind === "close"
    const braced = (n) => steps[n]?.kind === "command" && steps[n].words[0]?.text === "{"
    let name = null
    let from = -1
    if (words[0].text === "function" && words[1] !== undefined && !words[1].dynamic) {
      name = words[1].text
      if (words[2]?.text === "{") from = at
      else if (words.length === 2 && opens(at + 1) && braced(at + 3)) from = at + 3
      else if (words.length === 2 && braced(at + 1)) from = at + 1
    } else if (words.length === 1 && /^[A-Za-z_][\w.:-]*$/.test(words[0].text)) {
      name = words[0].text
      if (opens(at + 1) && braced(at + 3)) from = at + 3
    }
    if (name === null || from === -1) return -1
    let depth = 0
    let end = -1
    for (let i = from; i < steps.length && end === -1; i += 1) {
      if (steps[i].kind !== "command") continue
      const lead = steps[i].words
      for (let j = i === at ? 2 : 0; j < lead.length; j += 1) {
        if (lead[j].dynamic) break
        if (lead[j].text === "{") depth += 1
        else if (lead[j].text === "}") depth -= 1
        else if (!CommitHygiene.KEYWORDS.has(lead[j].text)) break
      }
      if (depth <= 0) end = i
    }
    if (end === -1) return -1
    const body = steps.slice(from, end + 1)
    if (from === at) body[0] = { ...body[0], words: body[0].words.slice(2) }
    context.functions.set(name, body)
    context.held = `the function ${name}`
    return end
  }

  static callFunction(name, args, scopes, context) {
    if (context.calls.length >= CommitHygiene.MAX_CALLS) {
      if (context.calls.includes(name)) return null
      throw new Error(CommitHygiene.TOO_DEEP)
    }
    const scope = scopes[scopes.length - 1]
    const { nest } = context
    const saved = scope.args
    scope.args = args
    context.calls.push(name)
    context.nest = 0
    const denial = CommitHygiene.walk(context.functions.get(name), scopes, context)
    context.calls.pop()
    context.nest = nest
    scope.args = saved
    return denial
  }

  static programDenial(invocation, scopes, context) {
    const scope = scopes[scopes.length - 1]
    let word = invocation.word ?? null
    const bare = word === null && !invocation.dynamic && !invocation.head.dynamic
    if (bare && !CommitHygiene.INERT.has(invocation.name)) {
      for (const file of context.written.keys()) {
        if (path.basename(file) === invocation.name)
          word = { text: file, dynamic: false, glob: false }
      }
    }
    if (word === null) {
      if (invocation.head.dynamic) context.unread ??= `the program ${invocation.head.text}`
      return null
    }
    const text = CommitHygiene.scriptFile(word, scope, context)
    if (text === null) return null
    const unread = CommitHygiene.take(context)
    const denial = CommitHygiene.fileDenial(text, word.text, scopes, context)
    context.unread = unread
    return denial
  }

  static shebang(text) {
    if (!text.startsWith("#!")) return null
    const end = text.indexOf("\n")
    const parts = text
      .slice(2, end === -1 ? text.length : end)
      .trim()
      .split(/\s+/)
    let i = 0
    if (path.basename(parts[0]) === "env") {
      i = 1
      while (i < parts.length && (parts[i].startsWith("-") || parts[i].includes("="))) i += 1
    }
    return parts[i] === undefined ? "" : path.basename(parts[i])
  }

  static carried(step, name, args, scopes, context) {
    if (CommitHygiene.INERT.has(name) || CommitHygiene.REMOTE.has(name)) return null
    const scope = scopes[scopes.length - 1]
    const flags = CommitHygiene.CARRIER_FLAGS.get(name) ?? []
    const short = flags.filter((flag) => flag.length === 2).map((flag) => flag[1])
    const texts = []
    for (let i = 0; i < args.length; i += 1) {
      const text = args[i].text
      const long = flags.find((flag) => flag.startsWith("--") && text.startsWith(`${flag}=`))
      const cluster = /^-[A-Za-z]+$/.test(text) && short.includes(text[text.length - 1])
      const stuck =
        /^-[A-Za-z]/.test(text) && /\s/.test(text)
          ? short.find((letter) => text.slice(1).includes(letter))
          : undefined
      if (long !== undefined) texts.push(text.slice(long.length + 1))
      else if ((flags.includes(text) || cluster) && args[i + 1] !== undefined) {
        texts.push(args[i + 1].text)
      } else if (stuck !== undefined) texts.push(text.slice(text.indexOf(stuck) + 1))
      else if (CommitHygiene.JOINERS.has(name) && /\s/.test(text)) texts.push(text)
    }
    for (const text of texts) {
      const denial = CommitHygiene.walkText(text, scopes, context)
      if (denial !== null) return denial
    }
    if (context.prose) return null
    const fed =
      name === "parallel" || name === "sem" ? CommitHygiene.inputText(step, scope, context) : null
    if (fed !== null) {
      const denial = CommitHygiene.walkText(fed, scopes, context)
      if (denial !== null) return denial
    }
    if (!CommitHygiene.FILE_TOOLS.has(name)) {
      for (const arg of args) {
        const file = arg.dynamic || arg.glob ? null : CommitHygiene.place(arg, scope)
        const made = file === null ? undefined : context.written.get(file)
        if (made === undefined || CommitHygiene.PROSE_FILES.test(file)) continue
        if (made.unknown) context.unread ??= `the file ${arg.text}`
        const unread = CommitHygiene.take(context)
        const denial = CommitHygiene.fileDenial(made.text, file, scopes, context)
        context.unread = unread
        if (denial !== null) return denial
      }
    }
    const supplies = CommitHygiene.SUPPLIERS.has(name)
    for (let i = 0; i < args.length; i += 1) {
      const before = args[i - 1]
      const runs = before !== undefined && /^-(exec|execdir|ok|okdir)$/.test(before.text)
      if (supplies && runs && args[i].text.includes("{}")) {
        context.unread ??= `a file that ${name} chooses`
      }
      if (args[i].dynamic) continue
      const base = path.basename(args[i].text)
      const rest = args.slice(i + 1)
      if (base === "git") {
        const shown = before !== undefined && !before.dynamic && /^(echo|printf)$/.test(before.text)
        if (shown) continue
        const git = CommitHygiene.gitInvocation(rest)
        if (git === null || git.sub === "") continue
        if (CommitHygiene.GIT_COMMANDS.has(git.sub) && !CommitHygiene.STAGING.has(git.sub)) continue
        const supplied = supplies || rest.some((arg) => arg.text.includes("{}"))
        const stop = rest.findIndex((arg) => !arg.dynamic && /^(;|\+|:::)$/.test(arg.text))
        const used = supplied && stop !== -1 ? rest.slice(0, stop) : rest
        const inner = {
          name: "git",
          args: used.map((arg) => (arg.text.includes("{}") ? { ...arg, dynamic: true } : arg)),
          piped: false,
          dynamic: false,
        }
        if (supplied) inner.supplier = name
        return CommitHygiene.gitStep(step, inner, scopes, context)
      }
      const runner =
        CommitHygiene.SHELLS.has(base) ||
        CommitHygiene.CARRIER_FLAGS.has(base) ||
        CommitHygiene.OTHER_RUNNERS.has(base) ||
        CommitHygiene.interpreter(base) !== null
      if (!runner) continue
      if (CommitHygiene.supplied(base, rest, false)) {
        context.unread ??= `what ${name} hands to ${base}`
      }
      const unread = CommitHygiene.take(context)
      const denial = CommitHygiene.runStep({ ...step, words: args.slice(i) }, scopes, context)
      context.unread = unread
      return denial
    }
    return null
  }

  static walkText(text, scopes, context, own = false, args = undefined) {
    if (context.depth >= 6) {
      if (!context.live && !CommitHygiene.mentionsGit(text)) return null
      const problem = "it nests commands more than six levels deep"
      return { deny: true, reason: CommitHygiene.literalMessage(problem) }
    }
    const { live, nest } = context
    const scope = scopes[scopes.length - 1]
    const saved = scope.args
    if (args !== undefined) scope.args = args
    context.depth += 1
    context.live = live || CommitHygiene.mentionsGit(text)
    context.nest = 0
    const inner = CommitHygiene.scan(text)
    const steps = own ? inner : [{ kind: "open" }, ...inner, { kind: "close" }]
    const denial = CommitHygiene.walk(steps, scopes, context)
    context.depth -= 1
    context.live = live
    context.nest = nest
    scope.args = saved
    return denial
  }

  static fromFile(denial, context) {
    const file = context.opened
    context.opened = null
    if (denial === null || file === null) return denial
    const note = `The command is in ${file}, which this command runs.`
    return { ...denial, reason: `${denial.reason}\n${note}` }
  }

  static leading(words) {
    const found = []
    let wrapped = false
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i]
      if (/^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(word.text)) found.push(word)
      else if (word.dynamic) break
      else if (word.text === "function") i += 1
      else if (CommitHygiene.KEYWORDS.has(word.text)) continue
      else if (CommitHygiene.WRAPPERS.has(word.text) || (wrapped && word.text.startsWith("-"))) {
        wrapped = true
      } else break
    }
    return { found, wrapped }
  }

  static runStep(raw, scopes, context) {
    context.steps += 1
    if (context.steps > CommitHygiene.MAX_STEPS) throw new Error(CommitHygiene.OVERLOAD)
    if (Date.now() - CommitHygiene.started > CommitHygiene.MAX_MS) {
      throw new Error(CommitHygiene.SLOW)
    }
    const scope = scopes[scopes.length - 1]
    const settle = (word) =>
      CommitHygiene.braces(word).flatMap((made) => CommitHygiene.resolved(made, scope, context))
    const step = { ...raw, words: raw.words.flatMap(settle), outputs: raw.outputs.flatMap(settle) }
    CommitHygiene.noteCreated(step.outputs, scope.dir, scope.known, context)
    if (step.words.length === 0) {
      CommitHygiene.noteWritten(step, "", [], scope, context)
      context.unread = null
      return null
    }
    const head = step.words[0]
    if (!head.dynamic && CommitHygiene.OPENERS.has(head.text)) context.nest += 1
    if (!head.dynamic && CommitHygiene.CLOSERS.has(head.text)) {
      context.nest = Math.max(0, context.nest - 1)
    }
    const invocation = CommitHygiene.invocation(step.words)
    const certain = step.lead === undefined && context.nest === 0
    const prefix = CommitHygiene.leading(step.words)
    for (const word of invocation === null ? prefix.found : invocation.assigns) {
      if (invocation === null) {
        CommitHygiene.assign(word, certain && !prefix.wrapped, scope, context)
        continue
      }
      const cut = word.text.indexOf("=")
      const name = word.text.slice(0, cut).replace(/\+$/, "")
      const value = word.text.slice(cut + 1)
      CommitHygiene.noteName(name, value, context)
      CommitHygiene.forget([name], scope, context)
      const runs = CommitHygiene.COMMAND_ENV.test(name) && !word.dynamic
      if (runs && CommitHygiene.mentionsGit(value)) {
        const denial = CommitHygiene.walkText(value, scopes, context)
        if (denial !== null) return denial
      }
    }
    if (invocation === null) {
      CommitHygiene.noteWritten(step, "", [], scope, context)
      context.unread = null
      return null
    }
    const { name, args } = invocation
    CommitHygiene.noteWritten(step, name, args, scope, context)
    CommitHygiene.noteVariables(step, name, args, scope, context)
    context.unread = null
    for (const text of invocation.scripts ?? []) {
      const denial = CommitHygiene.walkText(text, scopes, context)
      if (denial !== null) return denial
    }
    if (invocation.head === null) return null
    const names = /\.gitconfig|\.git\/config|\/git\/config/
    const edits = !CommitHygiene.INERT.has(name) && name !== "git"
    if (edits && step.words.some((word) => names.test(word.text))) context.reconfigured = name
    if (name === "cd" || name === "pushd" || name === "popd") {
      CommitHygiene.changeDir(scope, name, args, context)
      return null
    }
    if (name === "git") return CommitHygiene.gitStep(step, invocation, scopes, context)
    const dashed = /^git-(add|stage|commit|update-index|mv)$/.exec(name)
    if (dashed !== null) {
      const sub = { text: dashed[1], dynamic: false, glob: false }
      const inner = { ...invocation, name: "git", args: [sub, ...args] }
      return CommitHygiene.gitStep(step, inner, scopes, context)
    }
    CommitHygiene.noteHeld(step, name, context)
    const piped = []
    for (let from = step; from !== null && from !== undefined; from = from.feeder) {
      piped.push(...from.words.map((word) => word.text))
    }
    if (step.outputs.length > 0 && CommitHygiene.DECODES.test(piped.join(" "))) {
      for (const word of step.outputs) {
        const file = word.dynamic || word.glob ? null : CommitHygiene.place(word, scope)
        if (file !== null) context.decoded.add(file)
      }
    }
    const reads =
      name === "eval" || name === "source" || name === "." || CommitHygiene.SHELLS.has(name)
    const coded = args.find((arg) => arg.dynamic && CommitHygiene.DECODES.test(arg.text))
    if (reads && coded !== undefined) {
      context.encoded = true
      return CommitHygiene.blind(context, `the text of ${coded.text.slice(0, 60)}`)
    }
    if (name === "alias") {
      CommitHygiene.noteShellAlias(args, context)
      return null
    }
    const rest = args.map((arg) => (arg.dynamic ? arg.text : CommitHygiene.quoted(arg.text)))
    if (!invocation.dynamic && context.functions.has(name)) {
      return CommitHygiene.callFunction(name, args, scopes, context)
    }
    if (!invocation.dynamic && context.shellAliases.has(name)) {
      const text = [context.shellAliases.get(name), ...rest].join(" ")
      return CommitHygiene.walkText(text, scopes, context, true)
    }
    const whole = invocation.head.dynamic ? "" : invocation.head.text
    if (/\s/.test(whole) && CommitHygiene.mentionsGit(whole)) {
      const denial = CommitHygiene.walkText([whole, ...rest].join(" "), scopes, context)
      if (denial !== null) return denial
    }
    const git = invocation.dynamic ? CommitHygiene.gitInvocation(args) : null
    if (git !== null && CommitHygiene.STAGING.has(git.sub)) {
      if (!context.live) {
        const inner = { ...invocation, name: "git", dynamic: false }
        return CommitHygiene.gitStep(step, inner, scopes, context)
      }
      const problem = `its program comes from a shell expansion and its arguments read like git ${git.sub}`
      return { deny: true, reason: CommitHygiene.literalMessage(problem) }
    }
    const pattern =
      invocation.head.glob && !invocation.head.dynamic && !CommitHygiene.INERT.has(name)
    if (invocation.dynamic || pattern) {
      const hidden = CommitHygiene.blind(context, `the program ${invocation.head.text}`)
      if (hidden !== null) return hidden
    }
    const spec = CommitHygiene.interpreter(name)
    const reader =
      CommitHygiene.SHELLS.has(name) || CommitHygiene.OTHER_RUNNERS.has(name) || spec !== null
    if (invocation.piped && reader && CommitHygiene.supplied(name, args, true)) {
      const fed = CommitHygiene.inputText(step, scope, context)
      context.unread = null
      if (fed === null) {
        const hidden = CommitHygiene.blind(context, `what xargs hands to ${name}`)
        if (hidden !== null) return hidden
      } else {
        const denial = CommitHygiene.walkText(fed, scopes, context)
        if (denial !== null) return denial
      }
    }
    context.opened = null
    const script = CommitHygiene.scriptText(step, name, args, scope, context)
    const unseen = CommitHygiene.take(context)
    if (script !== null) {
      const given = invocation.piped && script.args !== undefined ? null : script.args
      const denial = CommitHygiene.walkText(script.text, scopes, context, script.own, given)
      return CommitHygiene.fromFile(denial, context) ?? CommitHygiene.blind(context, unseen)
    }
    const hidden = CommitHygiene.blind(context, unseen)
    if (hidden !== null) return hidden
    if (name === "source" || name === ".") CommitHygiene.forgetAll(scope, context)
    const inside =
      spec === null
        ? CommitHygiene.programDenial(invocation, scopes, context)
        : CommitHygiene.codeDenial(step, spec, args, scopes, context)
    const denial = CommitHygiene.fromFile(inside, context)
    if (denial !== null) return denial
    const unread = CommitHygiene.blind(context, CommitHygiene.take(context))
    if (unread !== null) return unread
    const carried = spec === null ? CommitHygiene.carried(step, name, args, scopes, context) : null
    if (carried !== null) return carried
    const handed = CommitHygiene.blind(context, CommitHygiene.take(context))
    if (handed !== null) return handed
    CommitHygiene.noteCreated(CommitHygiene.creations(name, args), scope.dir, scope.known, context)
    const probe = args.length > 0 && args.every((arg) => CommitHygiene.PROBES.has(arg.text))
    if ((!CommitHygiene.INERT.has(name) && !probe) || step.writes) {
      context.unstable = invocation.dynamic ? "a program named by a shell expansion" : name
    }
    return null
  }

  static walk(steps, scopes, context) {
    const loops = []
    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i]
      const scope = scopes[scopes.length - 1]
      if (step.kind === "open") {
        const captured = scope.captured === true || step.captures === true
        scopes.push({ ...scope, stack: [...scope.stack], vars: new Map(scope.vars), captured })
      } else if (step.kind === "close") {
        if (scopes.length > 1) scopes.pop()
      } else if (step.kind === "arithmetic") CommitHygiene.forgetAll(scope, context)
      else if (step.kind === "forget") CommitHygiene.forget(step.names, scope, context)
      else if (step.kind === "data") {
        CommitHygiene.forget(step.names, scope, context)
        if (CommitHygiene.holds(step.text)) context.held = `the array ${step.names[0]}`
      } else if (step.kind === "ambiguous") {
        if (!context.risky) continue
        const problem = "a quote inside ${...} is read differently by different shells"
        return { deny: true, reason: CommitHygiene.literalMessage(problem) }
      } else {
        const first = step.words[0]
        const word = first === undefined || first.dynamic ? "" : first.text
        const end = CommitHygiene.define(steps, i, context)
        if (end !== -1) {
          i = end
          continue
        }
        if (word === "do") loops.push(i)
        const denial = CommitHygiene.runStep(step, scopes, context)
        if (denial !== null) return denial
        const start = word === "done" ? loops.pop() : undefined
        if (start === undefined || context.loops >= 2 || !context.live) continue
        context.loops += 1
        context.nest += 1
        const again = CommitHygiene.walk(steps.slice(start, i), scopes, context)
        context.nest = Math.max(0, context.nest - 1)
        context.loops -= 1
        if (again !== null) return again
      }
    }
    return null
  }

  static check(command, startCwd, projectDir = startCwd) {
    CommitHygiene.started = Date.now()
    const live = CommitHygiene.mentionsGit(command)
    const context = {
      projectDir,
      tops: new Map(),
      pending: [],
      created: new Set(),
      unstable: null,
      aliases: new Map(),
      shellAliases: new Map(),
      functions: new Map(),
      lookups: new Map(),
      written: new Map(),
      poisoned: new Set(),
      hookDirs: new Set(),
      deferred: [],
      reconfigured: null,
      hooked: null,
      startup: null,
      held: null,
      unread: null,
      opened: null,
      walking: new Set(),
      encoded: false,
      decoded: new Set(),
      autocorrect: undefined,
      linked: false,
      ifs: false,
      live,
      risky: live && /\b(add|stage|commit)\b/.test(command),
      prose: false,
      nest: 0,
      depth: 0,
      steps: 0,
      loops: 0,
      calls: [],
    }
    const scopes = [{ dir: startCwd, known: true, previous: null, stack: [], vars: new Map() }]
    try {
      let denial = CommitHygiene.walk(CommitHygiene.scan(command), scopes, context)
      for (const text of context.deferred.splice(0)) {
        denial ??= CommitHygiene.walkText(text, scopes, context)
      }
      return denial ?? { deny: false }
    } catch (error) {
      const limits = [CommitHygiene.TOO_DEEP, CommitHygiene.OVERLOAD, CommitHygiene.SLOW]
      if (!(error instanceof Error) || !limits.includes(error.message)) throw error
      return { deny: true, reason: CommitHygiene.literalMessage(error.message) }
    }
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
    if (typeof command !== "string") return { deny: false }
    const cwd = typeof input.cwd === "string" && input.cwd.length > 0 ? input.cwd : fallbackCwd
    const project = process.env.CLAUDE_PROJECT_DIR
    return CommitHygiene.check(command, cwd, project && project.length > 0 ? project : cwd)
  }

  static failure(raw) {
    let command = ""
    try {
      command = String(JSON.parse(raw)?.tool_input?.command ?? "")
    } catch {
      return { deny: false }
    }
    if (!CommitHygiene.mentionsGit(command)) return { deny: false }
    const problem = "the hook failed while reading it, so nothing in it was checked"
    return { deny: true, reason: CommitHygiene.literalMessage(problem) }
  }

  static async main() {
    const problem = CommitHygiene.nodeProblem(process.versions.node)
    if (problem !== null) {
      process.stderr.write(`${problem}\n`)
      process.exit(1)
    }
    const chunks = []
    for await (const chunk of process.stdin) chunks.push(chunk)
    const raw = Buffer.concat(chunks).toString("utf8")
    let result
    try {
      result = CommitHygiene.decide(raw, process.cwd())
    } catch {
      result = CommitHygiene.failure(raw)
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
