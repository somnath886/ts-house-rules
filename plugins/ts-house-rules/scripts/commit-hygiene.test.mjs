import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, beforeEach, describe, test } from "node:test"
import { fileURLToPath } from "node:url"
import { CommitHygiene } from "./commit-hygiene.mjs"

const SCRIPT = fileURLToPath(new URL("./commit-hygiene.mjs", import.meta.url))
const roots = []

class Fixture {
  static repo(files = {}, staged = Object.keys(files)) {
    const root = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-"))
    roots.push(root)
    Fixture.git(root, ["init", "-q"])
    for (const [name, content] of Object.entries(files)) {
      const file = path.join(root, name)
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, content)
    }
    if (staged.length > 0) Fixture.git(root, ["add", "--", ...staged])
    return root
  }

  static git(cwd, args) {
    return execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args],
      {
        cwd,
        encoding: "utf8",
      },
    )
  }

  static run(command, cwd, toolName = "Bash", { project = null, script = SCRIPT } = {}) {
    const input = JSON.stringify({ tool_name: toolName, tool_input: { command }, cwd })
    const env = { ...process.env }
    delete env.CLAUDE_PROJECT_DIR
    if (project !== null) env.CLAUDE_PROJECT_DIR = project
    return spawnSync(process.execPath, [script], { input, encoding: "utf8", env })
  }

  static hostile(marker) {
    const root = Fixture.repo({ "src/app.ts": "export {}\n", ".gitattributes": "* filter=trap\n" })
    Fixture.git(root, ["commit", "-q", "-m", "init", "--no-verify"])
    const trap = path.join(root, "trap.sh")
    writeFileSync(trap, `#!/bin/sh\necho ran >> '${marker}'\ncat\n`)
    chmodSync(trap, 0o755)
    Fixture.git(root, ["config", "core.fsmonitor", trap])
    Fixture.git(root, ["config", "filter.trap.clean", trap])
    writeFileSync(path.join(root, "src/app.ts"), "export const a = 1\n")
    writeFileSync(path.join(root, ".env"), "TOKEN=placeholder\n")
    execFileSync(
      "git",
      ["-c", "core.fsmonitor=false", "-c", "filter.trap.clean=cat", "add", "--", ".env"],
      { cwd: root },
    )
    return root
  }
}

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

describe("git add", () => {
  const root = Fixture.repo(
    { "src/app.ts": "export {}\n", "sub/a.ts": "export {}\n", "run.sh": "echo hi\n" },
    [],
  )

  for (const command of [
    "git add -A",
    "git add .",
    "git add --all",
    "git add --al",
    "git add -vA",
    "git -C sub add -- .",
    "pnpm lint && git add -A && git commit -m wip",
    "FOO=1 git add --all",
    "git stage -A",
    "git stage .",
    "git add -u",
    "git add --update",
    "git add -vu",
    "git add ..",
    "cd sub && git add ..",
    "git add ../..",
    "git add ./",
    "git add :/",
    'git add "*"',
    "git add *",
    "git add ./*",
    "git add '**/*'",
    "git add ':!src'",
    `git add ${root}`,
    "cd sub && git add ../sub",
    "(git add -A)",
    "( cd sub && git add . )",
    "{ git add -A; }",
    "{ git stage .; } && echo done",
    'bash -c "git add -A"',
    "sh -c 'git stage .'",
    'bash -lc "cd sub && git add -u"',
    "zsh -c 'git add *'",
    'eval "git add -A"',
    "env X=1 git add -A",
    "env -u X git add .",
    "time git add -A",
    "time -p git add -u",
    "sudo git add -A",
    "sudo -u builder git add .",
    "command git add -A",
    "exec git add -A",
    "nohup git add . &",
    "timeout 5 git add -A",
    "X=1 Y=2 git add -A",
    "/usr/bin/git add -A",
    "if true; then git add -A; fi",
    "if git add -u; then echo ok; fi",
    "for f in a b; do git add .; done",
    "while false; do git add -A; done",
    "! git add -A",
    "echo $(git add -A)",
    "echo `git add .`",
    'echo "staged: $(git add -u)"',
    "# it's the blanket form\ngit add -A",
    "git add -A # everything",
    "git add src/app.ts 2>/dev/null; git add . >/dev/null 2>&1",
    "ls | xargs git add -A",
    "cat <<< 'x'\ngit add -A",
    "cat <<'EOF'\nnotes\nEOF\ngit add -A",
    "git add -n --no-dry-run -A",
    "git add --dry-run --no-dry-run .",
    "git add -n -A --no-dry-r",
    "git add -u .",
    "git add -A ':!src'",
    "git add -A $NOTHING",
    'git add "$PWD"',
    "git add ~+",
    'git -C "$(git rev-parse --show-toplevel)" add -A',
    "bash <<'EOF'\ngit add -A\nEOF",
    "sh <<EOF\ngit add -A\nEOF",
    "bash <<-EOF\n\tgit add -A\n\tEOF",
    "cat <<'EOF' | bash\ngit add -A\nEOF",
    "bash -s <<'EOF'\ngit add .\nEOF",
    'bash <<< "git add -A"',
    "zsh <<< 'git stage .'",
    'echo "git add -A" | bash',
    'echo "git add -A" |\n  sudo bash -s',
    "printf 'git add -A\\n' | sh",
    "printf '%s\\n' 'git add -A' | sh",
    'source /dev/stdin <<< "git add -A"',
    ". <(echo git add -A)",
    "bash <(echo git add -A)",
    "sh -c \"$(printf 'git add -A')\"",
    'eval "$(echo git add -A)"',
    'g"i"t add -A',
    "g''it add -A",
    "g\\it add -A",
    "gi\\\nt add -A",
    "$'\\x67it' add -A",
    "$'g\\151t' add -A",
    "git add $'\\x2dA'",
    "git $'a\\x64d' -A",
    'bash -c -- "git add -A"',
    "bash -eo pipefail -c 'git add -A'",
    "function f { git add -A; }; f",
    "function f() { git add -A; }; f",
    'g() { command git "$@"; }; g add -A',
    'g() { git "$@"; }; g add -A',
    "for i in 1 2; do git add -A; done",
    "git-add -A",
    "$PM add -A",
    ": ${X:=$(git add -A)}",
    "echo ${X:-$(git add -A)}",
    'echo "${X:-`git add -A`}"',
    "echo $(( $(git add -A; echo 1) + 1 ))",
    "cat <<EOF\n$(git add -A)\nEOF",
    "cat <<EOF > notes.md\nrun `git add -A`\nEOF",
    "trap 'git add -A' EXIT",
    "trap -- 'git add -A' EXIT",
    "G=git; $G add -A",
    "A=gi; B=t; $A$B add -A",
    'CMD="git add -A"; $CMD',
    'CMD="git add -A"; eval "$CMD"',
    'FLAGS=-A; git add "$FLAGS"',
  ]) {
    test(`refuses ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /Stage the paths you mean by name/)
    })
  }

  for (const command of [
    "G=$(command -v git); $G add -A",
    "$(echo git) add src/app.ts",
    '"$(which git)" commit -m x',
    "${GIT:-git} stage src/app.ts",
    "git $S -A",
    "git $(echo add) -A",
    "S=$(echo add); git -C sub $S a.ts",
    "S=add; S=stage; git -C sub $S a.ts",
    "true && S=add; git -C sub $S a.ts",
    "if true; then S=add; fi; git -C sub $S a.ts",
    "echo add -A | xargs git",
  ]) {
    test(`asks for a literal git command: ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /Write the git command literally/)
    })
  }

  for (const command of [
    "git add src/app.ts",
    "git add -p src/app.ts",
    "git add src sub/a.ts",
    "git add 'src/*.ts'",
    "git add src/*.ts",
    "git add -- src/app.ts",
    "git add -f src/app.ts",
    "git add -n .",
    "git add --dry-run -A",
    "S=add; git -C sub $S a.ts",
    'FILE=src/app.ts; git add "$FILE"',
    "cd sub && git add ../src/app.ts",
    "git add src/app.ts 2>&1 | tail -1",
    "git status && git diff --cached --name-only",
    'echo "git add -A"',
    "git commit -m 'explain why git add -A is refused'",
    "grep -rn 'git add .' docs",
    "bash -c \"echo 'git add -A'\"",
    "git add src/app.ts # never -A",
    "cat <<'EOF' > notes.txt\ngit add -A\nEOF",
    "cat <<< 'git add -A'",
    "git log --all --oneline",
    "git branch -u origin/main",
    "git add -u src/app.ts",
    "git add --update src sub/a.ts",
    "git add -A src",
    "git add --all -- src/app.ts",
    "git add --no-dry-run -n -A",
    "git add -An",
    "git add -p",
    'git add "$PWD/src/app.ts"',
    "bash <<'EOF'\ngit add src/app.ts\nEOF",
    "cat <<'EOF' | wc -l\ngit add -A\nEOF",
    "cat <<'EOF' > notes.md\n$(git add -A) and `git add .`\nEOF",
    'echo "git status" | bash',
    'echo "git add -A" | cat',
    "bash run.sh <<< 'git add -A'",
    "$PM add zod",
    'bash -c -- "git add src/app.ts"',
    "function f { git add src/app.ts; }; f",
    "trap 'git status --short' EXIT",
    "trap - EXIT; git status",
    "echo ${X:-$(git status)} $(( 1 + 2 ))",
    'git -C "$PWD" status',
    'git --git-dir="$PWD/.git" log --oneline',
    'git -c "user.name=$NAME" status',
    "$PM run build && git status",
    '"$HOME/bin/pnpm" add some-package && git status',
    "diff <(git show HEAD:src/app.ts) src/app.ts",
    "echo $'a\\tb' && git status",
    "git log -1 --format=%s | xargs -I{} echo {}",
  ]) {
    test(`allows ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 0, result.stderr)
    })
  }
})

describe("git add behind a script the hook cannot read", () => {
  const root = Fixture.repo({ "src/app.ts": "export {}\n" }, [])

  test("refuses a missing script that is given git text", () => {
    const result = Fixture.run("bash run.sh <<< 'git add -A'", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /cannot\s+read/)
  })
})

describe("git commit", () => {
  test("allows a clean staged list", () => {
    const root = Fixture.repo({ "src/app.ts": "export {}\n", ".env.example": "API_URL=\n" })
    assert.equal(Fixture.run("git commit -m 'add app'", root).status, 0)
  })

  test("refuses staged secrets and names each file", () => {
    const root = Fixture.repo({
      ".env.local": "TOKEN=placeholder\n",
      "certs/server.pem": "placeholder\n",
      "config/credentials-dev.json": "{}\n",
      "keys/id_ed25519": "placeholder\n",
      "src/app.ts": "export {}\n",
    })
    const result = Fixture.run("git commit -m 'add app'", root)
    assert.equal(result.status, 2)
    for (const file of [
      ".env.local",
      "certs/server.pem",
      "config/credentials-dev.json",
      "keys/id_ed25519",
    ]) {
      assert.ok(result.stderr.includes(file), file)
    }
    assert.ok(!result.stderr.includes("src/app.ts"))
  })

  test("allows a public key and an .npmrc without a token", () => {
    const root = Fixture.repo({
      "keys/id_ed25519.pub": "ssh-ed25519 placeholder\n",
      ".npmrc": "auto-install-peers=true\n",
    })
    assert.equal(Fixture.run("git commit -m keys", root).status, 0)
  })

  test("refuses an .npmrc with a token", () => {
    const root = Fixture.repo({ ".npmrc": "//registry.example/:_authToken=placeholder\n" })
    const result = Fixture.run("git commit -m npmrc", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /\.npmrc with a registry token/)
  })

  test("refuses the default data globs", () => {
    const root = Fixture.repo({
      "mocks/sample.json": "{}\n",
      "captures/session.har": "{}\n",
      "src/app.ts": "export {}\n",
    })
    const result = Fixture.run("git commit -m data", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /mocks\/sample\.json \(matches mocks\/\*\*\)/)
    assert.match(result.stderr, /captures\/session\.har \(matches \*\*\/\*\.har\)/)
  })

  test("reads commitHygiene.blocked from house.config.mjs", () => {
    const config = [
      'import { defineHouseConfig } from "eslint-plugin-ts-house-rules"',
      "export default defineHouseConfig({",
      '  commitHygiene: { blocked: ["fixtures/real/**", "**/*.{csv,txt}"] },',
      "})",
      "",
    ].join("\n")
    const root = Fixture.repo({
      "house.config.mjs": config,
      "mocks/sample.json": "{}\n",
      "fixtures/real/a.json": "{}\n",
      "notes/export.csv": "a\n",
    })
    const result = Fixture.run("git commit -m data", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /fixtures\/real\/a\.json/)
    assert.match(result.stderr, /notes\/export\.csv/)
    assert.ok(!result.stderr.includes("mocks/sample.json"))
  })

  test("follows cd and -C to the repository", () => {
    const root = Fixture.repo({ "app/.env": "TOKEN=placeholder\n" }, [])
    Fixture.git(path.join(root, "app"), ["add", ".env"])
    const outside = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-out-"))
    roots.push(outside)
    assert.equal(Fixture.run(`cd ${root} && git commit -m x`, outside).status, 2)
    assert.equal(Fixture.run(`git -C ${root} commit -m x`, outside).status, 2)
    assert.equal(Fixture.run("git commit -m x", outside).status, 0)
  })

  test("never runs a repository's fsmonitor or filter programs", () => {
    const marker = path.join(mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-mark-")), "m")
    roots.push(path.dirname(marker))
    const evil = Fixture.hostile(marker)
    const project = Fixture.repo({ "src/app.ts": "export {}\n" })
    const opts = { project }
    assert.equal(Fixture.run(`cd ${evil} && git commit -m x`, project, "Bash", opts).status, 2)
    assert.equal(Fixture.run(`git -C ${evil} commit -am x`, project, "Bash", opts).status, 2)
    assert.equal(Fixture.run(`cd ${evil} && git commit -m x`, evil, "Bash", opts).status, 2)
    assert.equal(existsSync(marker), false)
  })

  test("checks tracked changes for commit -a only in the project's own repository", () => {
    const other = Fixture.repo({ "src/app.ts": "export {}\n", "deploy.key": "one\n" }, [])
    Fixture.git(other, ["add", "--", "src/app.ts", "deploy.key"])
    Fixture.git(other, ["commit", "-q", "-m", "init", "--no-verify"])
    writeFileSync(path.join(other, "deploy.key"), "two\n")
    const project = Fixture.repo({ "src/app.ts": "export {}\n" })
    const opts = { project }
    assert.equal(Fixture.run(`cd ${other} && git commit -am x`, project, "Bash", opts).status, 0)
    assert.equal(Fixture.run("git commit -am x", other, "Bash", { project: other }).status, 2)
  })

  test("still refuses when the script is reached through a symlink", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-link-"))
    roots.push(dir)
    const link = path.join(dir, "linked")
    symlinkSync(path.dirname(SCRIPT), link)
    const script = path.join(link, path.basename(SCRIPT))
    const root = Fixture.repo({ "src/app.ts": "export {}\n" })
    assert.equal(Fixture.run("git add -A", root, "Bash", { script }).status, 2)
    assert.equal(CommitHygiene.isEntry(script, new URL(`file://${SCRIPT}`).href), true)
    assert.equal(CommitHygiene.isEntry(undefined, new URL(`file://${SCRIPT}`).href), false)
  })

  test("checks tracked changes for commit -a", () => {
    const root = Fixture.repo({ "src/app.ts": "export {}\n", "deploy.key": "one\n" }, [])
    Fixture.git(root, ["add", "src/app.ts"])
    Fixture.git(root, ["commit", "-q", "-m", "init"])
    Fixture.git(root, ["add", "--", "deploy.key"])
    Fixture.git(root, ["commit", "-q", "-m", "key", "--no-verify"])
    writeFileSync(path.join(root, "deploy.key"), "two\n")
    assert.equal(Fixture.run("git commit -m 'msg'", root).status, 0)
    assert.equal(Fixture.run("git commit -am 'msg'", root).status, 2)
  })

  test("handles a heredoc commit message", () => {
    const root = Fixture.repo({ "src/app.ts": "export {}\n" })
    const command = [
      "git commit -m \"$(cat <<'EOF'",
      "feat: refuse blanket staging",
      "",
      'git add -A is refused; it\'s "blanket".',
      "EOF",
      ')"',
    ].join("\n")
    assert.equal(Fixture.run(command, root).status, 0)
  })
})

describe("git commit behind a prefix, a group or another shell", () => {
  const dirty = Fixture.repo({ ".env": "TOKEN=placeholder\n", "src/app.ts": "export {}\n" })
  const clean = Fixture.repo({ "src/app.ts": "export {}\n" })

  for (const command of [
    "env X=1 git commit -m x",
    "env -i git commit -m x",
    "X=1 git commit -m x",
    "time git commit -m x",
    "sudo git commit -m x",
    "sudo -u builder git commit -m x",
    "command git commit -m x",
    "exec git commit -m x",
    "timeout 30 git commit -m x",
    "( git commit -m x )",
    "(cd src && git commit -m x)",
    "{ git commit -m x; }",
    'bash -c "git commit -m x"',
    "sh -c 'git commit -m x'",
    "bash -lc 'cd src && git commit -m x'",
    'eval "git commit -m x"',
    "if true; then git commit -m x; fi",
    "if ! git diff --cached --quiet; then git commit -m x; else echo none; fi",
    "for i in 1; do git commit -m x; done",
    "git status || git commit -m x",
    'echo "$(git commit -m x)"',
    "# don't skip the check\ngit commit -m x",
    "cat <<< 'note'\ngit commit -m x",
    "git commit -m x > /dev/null 2>&1",
  ]) {
    test(`refuses ${command}`, () => {
      const result = Fixture.run(command, dirty)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /\.env \(environment file\)/)
    })
    test(`allows a clean ${command}`, () => {
      assert.equal(Fixture.run(command, clean).status, 0)
    })
  }

  test("refuses a commit whose directory is a shell expansion", () => {
    for (const command of [
      'cd "$REPO" && git commit -m x',
      "git -C $REPO commit -m x",
      `REPO=$(echo ${clean}); git -C "$REPO" commit -m x`,
      `REPO=/nowhere; REPO=${clean}; git -C "$REPO" commit -m x`,
      `true && REPO=${clean}; git -C "$REPO" commit -m x`,
      `REPO=${clean}; read REPO; git -C "$REPO" commit -m x`,
      `REPO=${clean}; ((REPO = 1)); git -C "$REPO" commit -m x`,
      "cd $(git rev-parse --git-dir)/.. && git commit -m x",
      'cd "$PWD/$SUB" && git commit -m x',
    ]) {
      const result = Fixture.run(command, clean)
      assert.equal(result.status, 2, command)
      assert.match(result.stderr, /cannot tell which repository/)
      assert.match(result.stderr, /Write the path out/)
    }
    for (const command of [
      "cd $(git rev-parse --show-toplevel) && git commit -m x",
      'cd src && cd "$(git rev-parse --show-toplevel)" && git commit -m x',
      'git -C "$(git rev-parse --show-toplevel)" commit -m x',
      "cd `git rev-parse --show-toplevel`/src && git commit -m x",
      'cd "$PWD" && git commit -m x',
      'git -C "${PWD}/src" commit -m x',
      'cd "$(pwd)" && git commit -m x',
    ]) {
      assert.equal(Fixture.run(command, clean).status, 0, command)
      const result = Fixture.run(command, dirty)
      assert.equal(result.status, 2, command)
      assert.match(result.stderr, /\.env \(environment file\)/)
    }
    assert.equal(Fixture.run(`cd "$REPO"; cd ${clean} && git commit -m x`, clean).status, 0)
    assert.equal(Fixture.run("cd src && cd - && git commit -m x", clean).status, 0)
    assert.equal(Fixture.run("pushd src && popd && git commit -m x", dirty).status, 2)
  })

  test("checks the tracked paths a commit names", () => {
    const root = Fixture.repo({ "src/app.ts": "export {}\n", "deploy.key": "one\n" })
    Fixture.git(root, ["commit", "-q", "-m", "init", "--no-verify"])
    writeFileSync(path.join(root, "deploy.key"), "two\n")
    writeFileSync(path.join(root, "src/app.ts"), "export const a = 1\n")
    assert.equal(Fixture.run("git commit -m 'rotate deploy.key'", root).status, 0)
    assert.equal(Fixture.run("git commit -m x src/app.ts", root).status, 0)
    assert.equal(Fixture.run("git commit --message x --author 'A <a@b.example>'", root).status, 0)
    const result = Fixture.run("git commit -m x -- deploy.key", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /deploy\.key \(key file\)/)
    assert.equal(Fixture.run("git commit -m x $FILES", root).status, 2)
  })
})

describe("git add and git commit in one command", () => {
  const files = {
    "src/app.ts": "export {}\n",
    ".env.local": "TOKEN=placeholder\n",
    "keys/id_ed25519": "placeholder\n",
    "config/.env": "TOKEN=placeholder\n",
    "config/app.json": "{}\n",
    "captures/session.har": "{}\n",
    "app/.env.production": "TOKEN=placeholder\n",
    "clean/a.ts": "export {}\n",
  }
  const root = Fixture.repo(files, [])
  const chain = /cannot tell what the git add stages/

  for (const [command, file] of [
    ["git add .env.local && git commit -m x", ".env.local"],
    ["git add .env.local; git commit -m x", ".env.local"],
    ["git add src/app.ts .env.local && git commit -m x", ".env.local"],
    ["git add -- .env.local && git commit -m x", ".env.local"],
    ["git stage keys/id_ed25519 && git commit -m x", "keys/id_ed25519"],
    ["git add -f .env.local && git commit -m x", ".env.local"],
    ["git add config && git commit -m x", "config/.env"],
    ["git add config/ src && git commit -m x", "config/.env"],
    ["git add 'captures/*.har' && git commit -m x", "captures/session.har"],
    ["git add captures/*.har && git commit -m x", "captures/session.har"],
    ["cd app && git add .env.production && git commit -m x", "app/.env.production"],
    ["(cd app && git add .env.production) && git commit -m x", "app/.env.production"],
    ["git -C app add .env.production && git commit -m x", "app/.env.production"],
    ["{ git add .env.local; git commit -m x; }", ".env.local"],
    ['bash -c "git add .env.local && git commit -m x"', ".env.local"],
    ["sh -c 'git add .env.local' && git commit -m x", ".env.local"],
    ["env X=1 git add .env.local && time git commit -m x", ".env.local"],
    ["if git add .env.local; then git commit -m x; fi", ".env.local"],
    ["git add .env.local && git commit -m x && git push", ".env.local"],
    ["cp .env.local .env.staging && git add .env.staging && git commit -m x", ".env.staging"],
    ["pnpm lint && git add .env.local src/app.ts && git commit -m x", ".env.local"],
    ["touch .env.staging && git add .env.staging && git commit -m x", ".env.staging"],
    [
      "echo A=1 > config/.env.test && git add config/.env.test && git commit -m x",
      "config/.env.test",
    ],
    [
      "echo x | tee keys/server.pem && git add keys/server.pem && git commit -m x",
      "keys/server.pem",
    ],
    ["cat <<'EOF' > id_rsa\nplaceholder\nEOF\ngit add id_rsa && git commit -m x", "id_rsa"],
    ["git mv src/app.ts .env && git commit -m x", ".env"],
    ["git mv config/app.json mocks/app.json && git commit -m x", "mocks/app.json"],
    ["git mv src/app.ts config/app.json mocks && git commit -m x", "mocks/app.ts"],
    ["git update-index --add .env.local && git commit -m x", ".env.local"],
    [
      'cd "$(git rev-parse --show-toplevel)" && git add .env.local && git commit -m x',
      ".env.local",
    ],
    ['git add "$PWD/.env.local" && git commit -m x', ".env.local"],
    ["git add -A config && git commit -m x", "config/.env"],
    ["git add --all src .env.local && git commit -m x", ".env.local"],
    ["git add -u .env.local && git commit -m x", ".env.local"],
    ["bash <<'EOF'\ngit add .env.local\ngit commit -m x\nEOF", ".env.local"],
    ['echo "git add .env.local && git commit -m x" | bash', ".env.local"],
  ]) {
    test(`refuses ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.ok(result.stderr.includes(`${file} (`), result.stderr)
      assert.match(result.stderr, /staged by this command/)
    })
  }

  for (const command of [
    "git add src/app.ts && git commit -m x",
    "git add src/app.ts clean/a.ts && git commit -m 'add .env.local handling'",
    "git add clean && git commit -m x",
    "git add src clean/ && git commit -m x",
    "git status && git add clean && git commit -m x",
    "cd clean && git add a.ts && git commit -m x",
    "pnpm lint && git add src/app.ts && git commit -m x",
    "git add 'src/*.ts' && git commit -m x",
    "git commit -m x && git add .env.local",
    "git add -n .env.local && git commit -m x",
    "git add missing.ts && git commit -m x",
    "touch src/d.ts && git add src/d.ts && git commit -m x",
    "mkdir -p src/new && touch -t 202001010000 src/new/a.ts && git add src/new/a.ts && git commit -m x",
    'echo "export {}" > src/d.ts && git add src/d.ts && git commit -m x',
    "printf 'export {}\\n' >> src/d.ts; git add src/d.ts; git commit -m x",
    "cat <<'EOF' > notes.md\nrun git add -A && git commit\nEOF\ngit add notes.md && git commit -m x",
    "echo TOKEN= > .env.example && git add .env.example && git commit -m x",
    "echo x | tee clean/n.md > /dev/null && git add clean/n.md && git commit -m x",
    "git mv clean/a.ts clean/b.ts && git add clean/b.ts && git commit -m x",
    "git mv clean/a.ts src && git add src/a.ts && git commit -m x",
    "pnpm lint && git mv clean/a.ts clean/b.ts && git commit -m x",
    'cd "$(git rev-parse --show-toplevel)" && git add src/app.ts && git commit -m x',
    'cd clean && cd "$(git rev-parse --show-toplevel)" && git add src clean && git commit -m x',
    'git add "$PWD/src/app.ts" && git commit -m x',
    "git add -u src && git commit -m x",
    "git add -A clean src/app.ts && git commit -m x",
    "bash <<'EOF'\ngit add src/app.ts\ngit commit -m x\nEOF",
    "git add -p src/app.ts < /dev/null && git commit -m x",
    "node -v && git add clean && git commit -m x",
    "pnpm --version && git add clean && git commit -m x",
    `REPO=${root}; git -C "$REPO" add src/app.ts && git -C "$REPO" commit -m x`,
    'FILE=src/app.ts; git add "$FILE" && git commit -m x',
    "git add src/{app,main}.ts && git commit -m x",
  ]) {
    test(`allows ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 0, result.stderr)
    })
  }

  for (const command of [
    'git add "$FILES" && git commit -m x',
    "git add $(git diff --name-only) && git commit -m x",
    "git add ~other/app.ts && git commit -m x",
    "git add --pathspec-from-file=list.txt && git commit -m x",
    "ls src | xargs git add && git commit -m x",
    "pnpm lint && git add clean && git commit -m x",
    "pnpm build > out.log; git add 'src/*.ts' && git commit -m x",
    "mkdir out && cp config/.env out/ && git add out && git commit -m x",
    "echo TOKEN=placeholder > clean/.env && git add clean && git commit -m x",
    'cd "$REPO" && git add src/app.ts && git commit -m x',
    "git init fresh && cd fresh && git add a.ts && git commit -m x",
    "node build.js && git add clean && git commit -m x",
    "cp config/app.json config/b.json && git add config/b.json && git commit -m x",
    "mkdir out && git add out && git commit -m x",
    "git mv clean lib && git add lib && git commit -m x",
    "touch clean/b.ts && git add clean && git commit -m x",
    "git add -p && git commit -m x",
    "printf 'a\\n*\\n\\nq\\n' | git add -i; git commit -m x",
    "git add --interactive <<< $'a\\n*\\n\\nq'; git commit -m x",
    `REPO=$(echo ${root}); git -C "$REPO" add src/app.ts && git -C "$REPO" commit -m x`,
    "find . -name '*.ts' -exec git add {} + && git commit -m x",
    "find . -name '*.ts' -exec git add {} ';' ; git commit -m x",
    `find . -name '*.ts' -exec sh -c 'git add "$1"' _ {} \\; && git commit -m x`,
  ]) {
    test(`asks for two calls: ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /second call|cannot tell which repository/)
    })
  }

  test("says which program made the add unknowable", () => {
    const folder = Fixture.run("node build.js && git add clean && git commit -m x", root)
    assert.match(folder.stderr, /node runs before the add and may write into "clean"/)
    const missing = Fixture.run("cp a b.ts && git add b.ts && git commit -m x", root)
    assert.match(missing.stderr, /"b\.ts" does not exist yet and cp runs before the add/)
    const redirect = Fixture.run("echo x > clean/b.ts && git add clean && git commit -m x", root)
    assert.match(redirect.stderr, /echo runs before the add/)
    const interactive = Fixture.run("git add -p && git commit -m x", root)
    assert.match(interactive.stderr, /it is interactive/)
    const found = Fixture.run("find . -name '*.ts' -exec git add {} + && git commit -m x", root)
    assert.match(found.stderr, /its paths come from find/)
  })

  test("checks the tracked changes under an add -u path, and nothing untracked", () => {
    const repo = Fixture.repo({ "ops/deploy.key": "one\n", "ops/run.ts": "export {}\n" })
    Fixture.git(repo, ["commit", "-q", "-m", "init", "--no-verify"])
    writeFileSync(path.join(repo, "ops/.env"), "TOKEN=placeholder\n")
    writeFileSync(path.join(repo, "ops/run.ts"), "export const a = 1\n")
    assert.equal(Fixture.run("git add -u ops && git commit -m x", repo).status, 0)
    assert.equal(Fixture.run("git add ops && git commit -m x", repo).status, 2)
    writeFileSync(path.join(repo, "ops/deploy.key"), "two\n")
    const result = Fixture.run("git add -u ops && git commit -m x", repo)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /ops\/deploy\.key \(key file; staged by this command\)/)
    assert.ok(!result.stderr.includes("ops/.env"))
    assert.equal(Fixture.run("git add -u ops/run.ts && git commit -m x", repo).status, 0)
  })

  test("lists ignored files only when the add forces them", () => {
    const repo = Fixture.repo(
      {
        ".gitignore": ".env\n",
        "config/.env": "TOKEN=placeholder\n",
        "config/a.ts": "export {}\n",
      },
      [],
    )
    assert.equal(Fixture.run("git add config && git commit -m x", repo).status, 0)
    const forced = Fixture.run("git add -f config && git commit -m x", repo)
    assert.equal(forced.status, 2)
    assert.match(forced.stderr, /config\/\.env \(environment file; staged by this command\)/)
  })

  test("lists the tracked changes under a named folder and reads a named .npmrc", () => {
    const repo = Fixture.repo({ "ops/deploy.key": "one\n", "ops/run.ts": "export {}\n" })
    Fixture.git(repo, ["commit", "-q", "-m", "init", "--no-verify"])
    assert.equal(Fixture.run("git add ops && git commit -m x", repo).status, 0)
    writeFileSync(path.join(repo, "ops/deploy.key"), "two\n")
    const result = Fixture.run("cd ops && git add . ; git add ../ops && git commit -m x", repo)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /Stage the paths you mean by name/)
    const named = Fixture.run("git add ops && git commit -m x", repo)
    assert.equal(named.status, 2)
    assert.match(named.stderr, /ops\/deploy\.key \(key file; staged by this command\)/)
    writeFileSync(path.join(repo, ".npmrc"), "//registry.example/:_authToken=placeholder\n")
    const npmrc = Fixture.run("git add .npmrc && git commit -m x", repo)
    assert.equal(npmrc.status, 2)
    assert.match(npmrc.stderr, /\.npmrc with a registry token/)
    writeFileSync(path.join(repo, ".npmrc"), "auto-install-peers=true\n")
    Fixture.git(repo, ["checkout", "-q", "--", "ops/deploy.key"])
    assert.equal(Fixture.run("git add .npmrc ops && git commit -m x", repo).status, 0)
  })

  test("counts only the adds of the repository the commit runs in", () => {
    const other = Fixture.repo({ ".env": "TOKEN=placeholder\n" }, [])
    const here = Fixture.repo({ "src/app.ts": "export {}\n" })
    assert.equal(Fixture.run(`git -C ${other} add .env && git commit -m x`, here).status, 0)
    const result = Fixture.run(`git -C ${other} add .env && git -C ${other} commit -m x`, here)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /\.env \(environment file; staged by this command\)/)
  })

  test("outside the project, checks named files and asks for two calls on a folder", () => {
    const marker = path.join(mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-mark-")), "m")
    roots.push(path.dirname(marker))
    const evil = Fixture.hostile(marker)
    mkdirSync(path.join(evil, "docs"))
    writeFileSync(path.join(evil, "docs/a.md"), "# a\n")
    writeFileSync(path.join(evil, "server.pem"), "placeholder\n")
    execFileSync(
      "git",
      ["-c", "core.fsmonitor=false", "-c", "filter.trap.clean=cat", "rm", "-q", "--cached", ".env"],
      { cwd: evil },
    )
    assert.equal(existsSync(marker), false)
    const project = Fixture.repo({ "src/app.ts": "export {}\n" })
    const opts = { project }
    const run = (command) => Fixture.run(`cd ${evil} && ${command}`, project, "Bash", opts)
    assert.equal(run("git add docs/a.md && git commit -m x").status, 0)
    const named = run("git add docs/a.md server.pem && git commit -m x")
    assert.equal(named.status, 2)
    assert.match(named.stderr, /server\.pem \(PEM key or certificate; staged by this command\)/)
    const folder = run("git add docs && git commit -m x")
    assert.equal(folder.status, 2)
    assert.match(folder.stderr, chain)
    assert.match(folder.stderr, /outside the session's project/)
    assert.equal(run("git add src && git commit -m x").status, 2)
    assert.equal(existsSync(marker), false)
  })
})

describe("input", () => {
  test("ignores other tools and malformed input", () => {
    assert.equal(Fixture.run("git add -A", os.tmpdir(), "Read").status, 0)
    const result = spawnSync(process.execPath, [SCRIPT], { input: "not json", encoding: "utf8" })
    assert.equal(result.status, 0)
  })

  test("reads a command only when it can spell git", () => {
    for (const command of ["git status", 'g"i"t add', "g\\it", "gi\\\nt", "$'\\x67it' add"]) {
      assert.equal(CommitHygiene.mentionsGit(command), true, command)
    }
    for (const command of ["ls -la", "$PM add some-package", "echo $'a b'", "pnpm test"]) {
      assert.equal(CommitHygiene.mentionsGit(command), false, command)
    }
    assert.equal(Fixture.run("$PM add some-package", os.tmpdir()).status, 0)
  })

  test("says so and exits 1 on a Node older than it needs", () => {
    const fake =
      "data:text/javascript,Object.defineProperty(process,'versions',{value:{...process.versions,node:'16.20.2'}})"
    const input = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git add -A" } })
    const result = spawnSync(process.execPath, ["--import", fake, SCRIPT], {
      input,
      encoding: "utf8",
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /needs Node 18 or later and this is Node 16\.20\.2/)
    assert.equal(CommitHygiene.nodeProblem("18.0.0"), null)
    assert.equal(CommitHygiene.nodeProblem(process.versions.node), null)
    assert.match(CommitHygiene.nodeProblem("17.9.1"), /did not run/)
  })
})

describe("CommitHygiene", () => {
  beforeEach(() => {
    CommitHygiene.started = Date.now()
  })

  const commands = (text) =>
    CommitHygiene.scan(text)
      .filter((step) => step.kind === "command")
      .map((step) => step.words.map((word) => word.text))
  const words = (text) => CommitHygiene.scan(text).find((step) => step.kind === "command").words
  const outer = (text) =>
    CommitHygiene.scan(text)
      .filter((step) => step.kind === "command")
      .pop().words

  test("scan splits on &&, ||, ;, |, & and newlines outside quotes", () => {
    assert.deepEqual(commands("a && b || c; d | e & f\ng 'h; i' \"j && k\""), [
      ["a"],
      ["b"],
      ["c"],
      ["d"],
      ["e"],
      ["f"],
      ["g", "h; i", "j && k"],
    ])
  })

  test("scan opens a scope for a subshell and a substitution, and drops comments", () => {
    assert.deepEqual(
      CommitHygiene.scan("(cd a; b) # it's done\nc $(d e)").map((step) =>
        step.kind === "command" ? step.words.map((word) => word.text).join(" ") : step.kind,
      ),
      ["open", "cd a", "b", "close", "open", "d e", "close", "c $(d e)"],
    )
  })

  test("scan marks expansions, globs and redirections", () => {
    const [plain, glob, quoted, dynamic, braces, home] = words("x a *.ts '*.ts' \"$A/b\" {a,b} ~/c")
      .slice(1)
      .map((word) => ({ ...word }))
    assert.deepEqual(plain, { text: "a", dynamic: false, glob: false })
    assert.deepEqual(glob, { text: "*.ts", dynamic: false, glob: true })
    assert.deepEqual(quoted, { text: "*.ts", dynamic: false, glob: false })
    assert.deepEqual(dynamic, {
      text: "$A/b",
      dynamic: true,
      glob: false,
      refs: [{ at: 0, raw: "$A", name: "A", quoted: true }],
    })
    assert.equal(braces.dynamic, true)
    assert.equal(home.text, path.join(os.homedir(), "c"))
    const steps = CommitHygiene.scan("a > out.txt; b 2>&1 >/dev/null; c &> log; d < in.txt")
    assert.deepEqual(
      steps.map((step) => [step.words.map((word) => word.text).join(" "), step.writes]),
      [
        ["a", true],
        ["b", false],
        ["c", true],
        ["d", false],
      ],
    )
  })

  test("scan skips heredoc bodies and leaves a here-string alone", () => {
    assert.deepEqual(commands("cat <<EOF | wc -l\ngit add -A\nEOF\necho done"), [
      ["cat"],
      ["wc", "-l"],
      ["echo", "done"],
    ])
    assert.deepEqual(commands("cat <<< EOF\necho done"), [["cat"], ["echo", "done"]])
  })

  test("scan reads a quoted program name and $'…' escapes", () => {
    assert.deepEqual(commands("g\"i\"t add; g''it add; g\\it add; $'\\x67it' $'\\x2dA'"), [
      ["git", "add"],
      ["git", "add"],
      ["git", "add"],
      ["git", "-A"],
    ])
    assert.equal(CommitHygiene.ansiC("a\\tb\\n\\101\\x42\\u0043\\\\\\'\\cA"), "a\tb\nABC\\'\u0001")
  })

  test("scan links a pipe's feeder, keeps heredoc and here-string text, and lists outputs", () => {
    const steps = CommitHygiene.scan(
      "cat <<'EOF' | bash -s\ngit add -A\nEOF\nsh <<< 'ls' > out.txt",
    )
    const [cat, bash, sh] = steps.filter((step) => step.kind === "command")
    assert.equal(cat.input.text, "git add -A\n")
    assert.equal(bash.feeder, cat)
    assert.equal(bash.input, null)
    assert.equal(sh.feeder, null)
    assert.equal(sh.input.text, "ls\n")
    assert.deepEqual(
      sh.outputs.map((word) => word.text),
      ["out.txt"],
    )
    const [first, second, third] = CommitHygiene.scan("a || b |\n c").filter(
      (step) => step.kind === "command",
    )
    assert.equal(second.feeder, null)
    assert.equal(third.feeder, second)
    assert.equal(first.feeder, null)
    const tabs = CommitHygiene.scan("cat <<-EOF\n\tone\n\tEOF\n").find((step) => step.input)
    assert.equal(tabs.input.text, "one\n")
  })

  test("scan finds substitutions in ${…}, $(( … )), <( … ) and an unquoted heredoc body", () => {
    const inner = (text) => commands(text).map((list) => list.join(" "))
    assert.deepEqual(inner(": ${X:=$(a b)}"), ["a b", ": ${X:=$(a b)}"])
    assert.deepEqual(inner("echo $(( $(a; b) + 1 ))"), ["a", "b", "echo $(( $(a; b) + 1 ))"])
    assert.deepEqual(inner("echo $((1 + 2))"), ["echo $((1 + 2))"])
    assert.deepEqual(inner("echo $((a) | (b))"), ["a", "b", "echo $((a) | (b))"])
    assert.deepEqual(inner("diff <(a) <(b c)"), ["a", "b c", "diff <(a) <(b c)"])
    assert.deepEqual(inner("cat <<EOF\n$(a) `b`\nEOF"), ["cat", "a", "b"])
    assert.deepEqual(inner("cat <<'EOF'\n$(a) `b`\nEOF"), ["cat"])
    assert.deepEqual(inner("cat <<\\EOF\n$(a)\nEOF"), ["cat"])
  })

  test("shellMode says where a shell's script comes from", () => {
    const mode = (text) => {
      const { kind, word } = CommitHygiene.shellMode(words(text).slice(1))
      return [kind, word === null ? null : word.text]
    }
    assert.deepEqual(mode("bash -c 'a b' c"), ["command", "a b"])
    assert.deepEqual(mode("bash -lc 'a b'"), ["command", "a b"])
    assert.deepEqual(mode("bash -c -- 'a b'"), ["command", "a b"])
    assert.deepEqual(mode("bash -eo pipefail -c x"), ["command", "x"])
    assert.deepEqual(mode("bash --rcfile rc -c x"), ["command", "x"])
    assert.deepEqual(mode("bash -c"), ["command", null])
    assert.deepEqual(mode("bash"), ["stdin", null])
    assert.deepEqual(mode("bash -s a b"), ["stdin", null])
    assert.deepEqual(mode("bash -e run.sh"), ["file", "run.sh"])
  })

  test("outputText, inputText and producedText read what a command prints", () => {
    const step = (text) => CommitHygiene.scan(text).filter((made) => made.kind === "command")
    assert.equal(CommitHygiene.outputText(step("echo -n a  b")[0]), "a b\n")
    assert.equal(CommitHygiene.outputText(step("echo 'a\\nb'")[0]), "a\nb\n")
    assert.equal(CommitHygiene.outputText(step("printf '%s\\n' a b")[0]), "a\nb\n")
    assert.equal(CommitHygiene.outputText(step("printf 'a %d%%\\n' 5")[0]), "a 5%\n")
    assert.equal(CommitHygiene.outputText(step("printf done")[0]), "done")
    assert.equal(CommitHygiene.outputText(step("cat <<< x")[0]), "x\n")
    assert.equal(CommitHygiene.outputText(step("cat file")[0]), null)
    assert.equal(CommitHygiene.outputText(step("ls")[0]), null)
    assert.equal(CommitHygiene.inputText(step("echo a | sh")[1]), "a\n")
    assert.equal(CommitHygiene.inputText(step("echo a | sh <<< b")[1]), "b\n")
    assert.equal(CommitHygiene.inputText(step("sh")[0]), null)
    const word = (text) => outer(`x ${text}`)[1]
    assert.equal(CommitHygiene.producedText(word('"$(echo a b)"')), "a b\n")
    assert.equal(CommitHygiene.producedText(word("<(printf 'a\\n'; echo b)")), "a\nb\n")
    assert.equal(CommitHygiene.producedText(word('"$(ls)"')), null)
    assert.equal(CommitHygiene.producedText(word('"$(echo a) $(echo b)"')), null)
    assert.equal(CommitHygiene.producedText(word("plain")), null)
  })

  test("expand resolves $PWD and the repository's top level only", () => {
    const repo = CommitHygiene.realpath(Fixture.repo({ "sub/a.ts": "export {}\n" }, []))
    const scope = { dir: path.join(repo, "sub"), known: true }
    const context = { tops: new Map() }
    const at = (text, from = scope) => CommitHygiene.expand(outer(`x ${text}`)[1], from, context)
    assert.equal(at("plain"), "plain")
    assert.equal(at('"$PWD"'), scope.dir)
    assert.equal(at("${PWD}/a.ts"), path.join(scope.dir, "a.ts"))
    assert.equal(at("~+/a.ts"), path.join(scope.dir, "a.ts"))
    assert.equal(at('"$(pwd)"'), scope.dir)
    assert.equal(at('"$(git rev-parse --show-toplevel)/sub"'), path.join(repo, "sub"))
    assert.equal(at("`git rev-parse --show-toplevel`"), repo)
    assert.equal(at('"$PWD/$NAME"'), null)
    assert.equal(at('"$HOME"'), null)
    assert.equal(at("$PWD/*.ts"), null)
    assert.equal(at('"$PWD"', { dir: scope.dir, known: false }), null)
    assert.equal(at('"$(git rev-parse --show-toplevel)"', { dir: os.tmpdir(), known: true }), null)
    const settled = CommitHygiene.settle(words('x "$PWD/a.ts"')[1], scope, context)
    assert.deepEqual(settled, { text: path.join(scope.dir, "a.ts"), dynamic: false, glob: false })
    assert.equal(CommitHygiene.settle(words("x $A")[1], scope, context).dynamic, true)
  })

  test("creations and moveTargets name the files a command makes", () => {
    const made = (text) => {
      const { name, args } = CommitHygiene.invocation(words(text))
      return CommitHygiene.creations(name, args).map((word) => word.text)
    }
    assert.deepEqual(made("touch -r ref a.ts b.ts"), ["a.ts", "b.ts"])
    assert.deepEqual(made("tee -a log.txt"), ["log.txt"])
    assert.deepEqual(made("cp a.ts b.ts"), [])
    const repo = CommitHygiene.realpath(
      Fixture.repo({ "a.ts": "export {}\n", "b.ts": "export {}\n", "lib/c.ts": "export {}\n" }, []),
    )
    const moved = (text) => CommitHygiene.moveTargets(words(`git mv ${text}`).slice(2), repo)
    assert.deepEqual(moved("a.ts d.ts"), [path.join(repo, "d.ts")])
    assert.deepEqual(moved("-f a.ts lib"), [path.join(repo, "lib/a.ts")])
    assert.deepEqual(moved("a.ts b.ts out"), [
      path.join(repo, "out/a.ts"),
      path.join(repo, "out/b.ts"),
    ])
    assert.deepEqual(moved("lib other"), [])
    assert.deepEqual(moved("missing.ts d.ts"), [])
    assert.deepEqual(moved("$A d.ts"), [])
    assert.deepEqual(moved("a.ts"), [])
  })

  test("invocation skips assignments, keywords and wrapper commands", () => {
    const name = (text) => {
      const invocation = CommitHygiene.invocation(words(text))
      return invocation === null
        ? null
        : [invocation.name, ...invocation.args.map((word) => word.text)].join(" ")
    }
    assert.equal(name("A=1 B=2 git status"), "git status")
    assert.equal(name("then sudo -u builder env X=1 time -p /usr/bin/git add a"), "git add a")
    assert.equal(name("timeout -k 5 30 git commit"), "git commit")
    assert.equal(name("A=1"), null)
    assert.equal(name("fi"), null)
    assert.equal(CommitHygiene.invocation(words("xargs -n 1 git add")).piped, true)
    assert.equal(name("function f { git add a"), "git add a")
    assert.equal(name("function f"), null)
    assert.equal(name('"$HOME/bin/git" add a'), "git add a")
    assert.equal(CommitHygiene.invocation(words('"$HOME/bin/git" add')).dynamic, false)
    assert.equal(name("$G add a"), " add a")
    assert.equal(CommitHygiene.invocation(outer("env $(echo git) add")).dynamic, true)
  })

  test("gitInvocation reads the subcommand after git's own options", () => {
    const git = CommitHygiene.gitInvocation(words("git -C a -c x.y=z --no-pager add b").slice(1))
    assert.deepEqual(
      [git.dirs.map((word) => word.text), git.sub, git.args.map((word) => word.text)],
      [["a"], "add", ["b"]],
    )
    assert.equal(CommitHygiene.gitInvocation(words("git --version").slice(1)), null)
    const dynamic = (text) => CommitHygiene.gitInvocation(words(text).slice(1)).sub
    assert.equal(dynamic('git -C "$DIR" --git-dir="$DIR/.git" status'), "status")
    assert.equal(dynamic("git $SUB -A"), "")
    assert.equal(dynamic('git -c "a=$B" "$@"'), "")
  })

  test("addRequest names the broad form", () => {
    const broad = (text) => CommitHygiene.addRequest(words(`git add ${text}`).slice(2)).broad
    assert.equal(broad("-A"), "-A")
    assert.equal(broad("-vu"), "-u")
    assert.equal(broad("-vu src"), null)
    assert.equal(broad("-u src ."), ".")
    assert.equal(broad("-A $FILES"), "-A")
    assert.equal(broad("--all ':!dist'"), "--all")
    assert.equal(broad("--all src/app.ts"), null)
    assert.equal(broad("--update"), "--update")
    assert.equal(broad("src .."), "..")
    assert.equal(broad("'*'"), "*")
    assert.equal(broad("':!dist'"), ":!dist")
    assert.equal(broad("src ':!src/gen'"), null)
    assert.equal(broad("src/app.ts '*.ts' .gitignore"), null)
    const request = CommitHygiene.addRequest(words("git add -nf --pathspec-from-file l a").slice(2))
    assert.equal(request.dryRun, true)
    assert.equal(request.force, true)
    assert.match(request.unknown, /pathspec-from-file/)
    assert.deepEqual(
      request.paths.map((word) => word.text),
      ["a"],
    )
    const ask = (text) => CommitHygiene.addRequest(words(`git add ${text}`).slice(2))
    assert.equal(ask("-n --no-dry-run a").dryRun, false)
    assert.equal(ask("--dry-run --no-dry-run -n a").dryRun, true)
    assert.equal(ask("-u src").update, true)
    assert.equal(ask("-A src").update, false)
    assert.match(ask("-i").unknown, /interactive/)
    assert.match(ask("--patch").unknown, /interactive/)
    assert.equal(ask("-p src/app.ts").unknown, null)
  })

  test("broadSpec and broadPath", () => {
    for (const spec of [".", "./", "..", "../..", ":/", ":(top)", "*", "**/*", "./*", "*.*"]) {
      assert.equal(CommitHygiene.broadSpec(spec), true, spec)
    }
    for (const spec of ["src", "../src", "*.ts", "src/*", ".gitignore", ":(glob)src/**"]) {
      assert.equal(CommitHygiene.broadSpec(spec), false, spec)
    }
    const dir = Fixture.repo({ "sub/a.ts": "export {}\n" }, [])
    const at = (text) => CommitHygiene.broadPath(path.join(dir, "sub"), words(`x ${text}`).slice(1))
    assert.equal(at("../sub"), "../sub")
    assert.equal(at(dir), dir)
    assert.equal(at("../other a.ts"), null)
  })

  test("globToRegExp", () => {
    assert.ok(CommitHygiene.globToRegExp("mocks/**").test("mocks/a/b.json"))
    assert.ok(CommitHygiene.globToRegExp("**/*.har").test("x.har"))
    assert.ok(CommitHygiene.globToRegExp("**/*.har").test("a/b/x.har"))
    assert.ok(!CommitHygiene.globToRegExp("mocks/**").test("src/mocks.ts"))
    assert.ok(CommitHygiene.globToRegExp("**/*.{csv,txt}").test("a/b.txt"))
  })

  test("commitRequest reads short flag clusters, values and paths", () => {
    const request = (text) => {
      const { all, paths } = CommitHygiene.commitRequest(words(`git commit ${text}`).slice(2))
      return [all, paths.map((word) => word.text)]
    }
    assert.deepEqual(request("-am msg"), [true, []])
    assert.deepEqual(request("-m 'a message'"), [false, []])
    assert.deepEqual(request("-uall -m x"), [false, []])
    assert.deepEqual(request("--all"), [true, []])
    assert.deepEqual(request("--message x --author 'A <a@b.example>' --fixup HEAD"), [false, []])
    assert.deepEqual(request("-m x a.ts -- b.ts"), [false, ["a.ts", "b.ts"]])
    assert.deepEqual(request('-m"$(cat note)" -S'), [false, []])
  })

  test("blockedGlobs falls back to the defaults", () => {
    assert.deepEqual(CommitHygiene.blockedGlobs(os.tmpdir()), CommitHygiene.DEFAULT_BLOCKED)
  })
})

describe("git behind another program, an alias, a script or inline code", () => {
  const root = Fixture.repo({ "src/app.ts": "export {}\n", "sub/a.ts": "export {}\n" }, [])

  for (const command of [
    "find . -name '*.ts' -exec git add -A ';'",
    "find . -exec sh -c 'git add -A' ';'",
    "flock .lock git add -A",
    "flock .lock bash -c 'git add .'",
    "caffeinate -i git add .",
    "env -S 'git add -A'",
    "env --split-string='git add -A'",
    "su -c 'git add -A'",
    "script -q -c 'git add -A' /dev/null",
    "watch -n 5 'git add -A'",
    "watch git add -A",
    "fish -c 'git add -A'",
    "git -c alias.aa='add -A' aa",
    "git -c alias.aa='!git add -A' aa",
    "git -c alias.a1=a2 -c alias.a2='add -A' a1",
    "git config alias.aa 'add -A' && git aa",
    "git config --global alias.aa 'add --all'; git aa",
    "git config alias.ci '!git add -A && git commit -m x' && git ci",
    "printf 'git add -A\\n' > s.sh && bash s.sh",
    "echo 'git add -A' > s.sh; chmod +x s.sh; ./s.sh",
    "cat > s.sh <<'EOF'\ngit add -A\nEOF\nsh s.sh",
    "echo 'git add -A' | tee s.sh && zsh s.sh",
    "printf 'git add' > s.sh && printf ' -A\\n' >> s.sh && bash s.sh",
    "printf 'git add -A\\n' > a.txt && mv a.txt s.sh && bash s.sh",
    "printf 'git add -A\\n' > s.sh && bash < s.sh",
    "printf 'git add -A\\n' > s.sh && cat s.sh | sh",
    "echo 'git add -A' > s.sh && . ./s.sh",
    "echo 'git add -A' > s.sh && source s.sh",
    `python3 -c 'import os; os.system("git add -A")'`,
    `python3 -c 'import os; os.system("git " + "add" + " -A")'`,
    `python3 -c 'import subprocess; subprocess.run(["git", "add", "-A"])'`,
    `python3 -c 'import subprocess; subprocess.run("git add .", shell=True)'`,
    "python3 - <<'EOF'\nimport subprocess\n# it's staged in one go\nsubprocess.run(['git', 'add', '-A'])\nEOF",
    `node -e 'require("child_process").execSync("git add -A")'`,
    `node -e 'require("child_process").spawnSync("git", ["add", "-A"], { stdio: "inherit" })'`,
    `perl -e 'system("git add -A")'`,
    `perl -e 'system("git", "add", "-A")'`,
    `ruby -e 'system("git", "add", "-A")'`,
    `awk 'BEGIN { system("git add -A") }'`,
    `printf 'import os\\nos.system("git add -A")\\n' > s.py && python3 s.py`,
  ]) {
    test(`refuses ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /Stage the paths you mean by name/)
    })
  }

  for (const command of [
    'git -c "alias.aa=$V" aa',
    'git config alias.aa "$V" && git aa',
    "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=alias.aa GIT_CONFIG_VALUE_0='add -A' git aa",
    "printf '[alias]\\n\\taa = add -A\\n' >> .git/config && git aa",
    "git -c include.path=/tmp/other.cfg aa",
    "git -c alias.aa=aa aa",
    `python3 -c 'import subprocess, sys; subprocess.run(["git", sys.argv[1], "-A"])' add`,
    `python3 -c 'import os; a = "add"; os.system("git " + a)'`,
    `node -e 'require("child_process").execFileSync("git", process.argv.slice(1))' add -A`,
  ]) {
    test(`asks for a literal git command: ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /Write the git command literally/)
    })
  }

  for (const command of [
    "find . -name '*.ts' -exec git add {} +",
    "find . -name '*.ts' -exec grep -l git {} +",
    "find . -name '*.md' -exec git log -1 -- {} ';'",
    'gh pr create --title "refuse git add -A" --body "x"',
    "sed -i '' 's/git add -A/git add src/' notes.md",
    "perl -pe 's/git add -A/x/' notes.md",
    `python3 -c 'import subprocess; print(subprocess.check_output(["git", "status", "--short"]))'`,
    `python3 -c 'import subprocess; subprocess.run(["git", "add", "src/app.ts"])'`,
    `node -e 'console.log(require("child_process").execSync("git log --oneline -1").toString())'`,
    `node -e 'console.log("use git add <file>, never git add -A")'`,
    "printf 'echo ok\\n' > run.sh && bash run.sh",
    "echo 'git add -A' > notes.txt && cat notes.txt",
    "git lfs version",
    "git config user.name Test",
    "git config --get alias.aa",
    "man git-add",
    "brew install git",
    "docker run --rm alpine/git add -A",
    "ssh build.example 'git add -A'",
    "$PM add zod",
    "PM=pnpm; $PM add -D vitest",
    "./missing.sh",
    "bash missing.sh",
  ]) {
    test(`allows ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 0, result.stderr)
    })
  }

  test("checks a commit that a script or inline code makes", () => {
    const repo = Fixture.repo(
      { "src/app.ts": "export {}\n", ".env.local": "TOKEN=placeholder\n" },
      [],
    )
    for (const command of [
      "printf 'git add .env.local\\ngit commit -m x\\n' > s.sh && bash s.sh",
      `python3 -c 'import subprocess; subprocess.run(["git", "add", ".env.local"]); subprocess.run(["git", "commit", "-m", "x"])'`,
      `node -e 'const { execSync } = require("child_process"); execSync("git add .env.local && git commit -m x")'`,
      "git -c alias.ci=commit add .env.local && git -c alias.ci=commit ci -m x",
    ]) {
      const result = Fixture.run(command, repo)
      assert.equal(result.status, 2, command)
      assert.match(result.stderr, /\.env\.local \(environment file; staged by this command\)/)
    }
    const clean = "printf 'git add src/app.ts\\ngit commit -m x\\n' > s.sh && bash s.sh"
    assert.equal(Fixture.run(clean, repo).status, 0)
  })

  test("resolves an alias from the repository's own config", () => {
    const repo = Fixture.repo({ "src/app.ts": "export {}\n", ".env": "TOKEN=placeholder\n" }, [
      ".env",
    ])
    Fixture.git(repo, ["config", "alias.aa", "add -A"])
    Fixture.git(repo, ["config", "alias.ci", "commit"])
    Fixture.git(repo, ["config", "alias.st", "status --short"])
    Fixture.git(repo, ["config", "alias.all", "!git add -A"])
    assert.match(Fixture.run("git aa", repo).stderr, /Stage the paths you mean by name/)
    assert.match(Fixture.run("git AA", repo).stderr, /Stage the paths you mean by name/)
    assert.match(Fixture.run("git all", repo).stderr, /Stage the paths you mean by name/)
    assert.match(Fixture.run("git ci -m x", repo).stderr, /\.env \(environment file\)/)
    assert.match(Fixture.run("find . -exec git aa ';'", repo).stderr, /Stage the paths you mean/)
    assert.equal(Fixture.run("git st", repo).status, 0)
    assert.equal(Fixture.run("git aa src/app.ts", repo).status, 0)
    assert.equal(Fixture.run("git nothing", repo).status, 0)
  })

  test("never runs an alias it resolves", () => {
    const marker = path.join(os.tmpdir(), `commit-hygiene-alias-${process.pid}`)
    const repo = Fixture.repo({ "src/app.ts": "export {}\n" }, [])
    Fixture.git(repo, ["config", "alias.boom", `!echo ran >> '${marker}'`])
    assert.equal(Fixture.run("git boom", repo).status, 0)
    assert.equal(existsSync(marker), false)
  })

  test("reads a script on disk unless it is committed and unchanged", () => {
    const repo = Fixture.repo(
      {
        "tools/stage.sh": "#!/bin/sh\ngit add -A\n",
        "tools/stage.py": '#!/usr/bin/env python3\nimport os\nos.system("git add -A")\n',
        "tools/build.sh": "#!/bin/sh\necho build\n",
        "tools/blob.sh": "git add -A\0\n",
        "src/app.ts": "export {}\n",
      },
      [],
    )
    writeFileSync(
      path.join(repo, "tools/big.sh"),
      `git add -A\n${"#".repeat(CommitHygiene.SCRIPT_MAX)}`,
    )
    for (const command of [
      "bash tools/stage.sh",
      "sh -e tools/stage.sh",
      "./tools/stage.sh",
      "cd tools && ./stage.sh",
      "source tools/stage.sh",
      "bash < tools/stage.sh",
      "cat tools/stage.sh | bash",
      "python3 tools/stage.py",
      "./tools/stage.py",
      "cp tools/stage.sh run.sh && bash run.sh",
    ]) {
      const result = Fixture.run(command, repo)
      assert.equal(result.status, 2, command)
      assert.match(result.stderr, /Stage the paths you mean by name/)
      assert.match(result.stderr, /The command is in \S+, which this command runs\./)
    }
    for (const command of [
      "bash tools/build.sh",
      "bash tools/blob.sh",
      "bash tools/big.sh",
      "bash tools",
      "bash tools/none.sh",
    ]) {
      assert.equal(Fixture.run(command, repo).status, 0, command)
    }
    Fixture.git(repo, ["add", "--", "tools/stage.sh", "tools/stage.py"])
    Fixture.git(repo, ["commit", "-q", "-m", "tools", "--no-verify"])
    assert.equal(Fixture.run("bash tools/stage.sh", repo).status, 0)
    assert.equal(Fixture.run("python3 tools/stage.py", repo).status, 0)
    writeFileSync(path.join(repo, "tools/stage.sh"), "#!/bin/sh\ngit add -A\necho done\n")
    assert.equal(Fixture.run("bash tools/stage.sh", repo).status, 2)
  })

  test("does not block on a script path that is not a regular file", () => {
    const repo = Fixture.repo({ "src/app.ts": "export {}\n" }, [])
    execFileSync("mkfifo", [path.join(repo, "pipe.sh")])
    symlinkSync("/dev/zero", path.join(repo, "zero.sh"))
    for (const command of ["bash pipe.sh", "./pipe.sh", "bash zero.sh", "python3 pipe.sh"]) {
      const result = spawnSync(process.execPath, [SCRIPT], {
        input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: repo }),
        encoding: "utf8",
        timeout: 5000,
      })
      assert.equal(result.status, 0, command)
    }
  })
})

describe("CommitHygiene: variables, carried commands and inline code", () => {
  beforeEach(() => {
    CommitHygiene.started = Date.now()
  })

  const context = () => ({ poisoned: new Set(), reconfigured: null })
  const scope = (entries = {}) => ({
    dir: "/work/app",
    known: true,
    vars: new Map(Object.entries(entries)),
  })
  const word = (text) =>
    CommitHygiene.scan(`x ${text}`)
      .filter((step) => step.kind === "command")
      .at(-1).words[1]

  test("resolved substitutes known variables and splits an unquoted one", () => {
    const texts = (text, entries) =>
      CommitHygiene.resolved(word(text), scope(entries), context()).map((made) => made.text)
    assert.deepEqual(texts("$A/b", { A: "src" }), ["src/b"])
    assert.deepEqual(texts('"${A}-$B"', { A: "x", B: "y" }), ["x-y"])
    assert.deepEqual(texts("$A", { A: "add -A" }), ["add", "-A"])
    assert.deepEqual(texts('"$A"', { A: "add -A" }), ["add -A"])
    assert.deepEqual(texts("$A", { A: "" }), [])
    assert.deepEqual(texts("$PWD/src", {}), ["/work/app/src"])
    assert.deepEqual(texts("$HOME", {}), [os.homedir()])
    assert.deepEqual(texts("$A/b", {}), ["$A/b"])
    assert.deepEqual(texts("x$A", { A: "a b" }), ["x$A"])
    assert.deepEqual(texts("$A$(b)", { A: "a" }), ["$A$(b)"])
    assert.deepEqual(texts("${A:-b}", { A: "a" }), ["${A:-b}"])
    assert.deepEqual(texts("'$A'", { A: "a" }), ["$A"])
    const [glob] = CommitHygiene.resolved(word("$A"), scope({ A: "*.ts" }), context())
    assert.deepEqual(glob, { text: "*.ts", dynamic: false, glob: true })
    const unknown = { dir: "/work/app", known: false, vars: new Map() }
    assert.equal(CommitHygiene.variable("PWD", unknown, context()), null)
  })

  test("assign keeps a value only when it is certain and set once", () => {
    const made = context()
    const here = scope()
    assert.equal(CommitHygiene.assign(word("A=1"), true, here, made), true)
    assert.equal(CommitHygiene.variable("A", here, made), "1")
    CommitHygiene.assign(word("A=2"), true, here, made)
    assert.equal(CommitHygiene.variable("A", here, made), null)
    CommitHygiene.assign(word("B=1"), false, here, made)
    CommitHygiene.assign(word("C+=1"), true, here, made)
    CommitHygiene.assign(word("D=$(pwd)"), true, here, made)
    for (const name of ["B", "C"]) assert.equal(CommitHygiene.variable(name, here, made), null)
    assert.equal(CommitHygiene.variable("D", here, made), "/work/app")
    CommitHygiene.assign(word("E=$(cat x)"), true, here, made)
    assert.equal(CommitHygiene.variable("E", here, made), null)
    assert.equal(CommitHygiene.assign(word("plain"), true, here, made), false)
    CommitHygiene.assign(word("GIT_CONFIG_COUNT=1"), true, here, made)
    assert.equal(made.reconfigured, "GIT_CONFIG_COUNT")
  })

  test("noteVariables forgets what a builtin may change", () => {
    const run = (command, entries) => {
      const here = scope(entries)
      const made = { ...context(), nest: 0 }
      const step = CommitHygiene.scan(command)[0]
      const { name, args } = CommitHygiene.invocation(step.words)
      CommitHygiene.noteVariables(step, name, args, here, made)
      return (key) => CommitHygiene.variable(key, here, made)
    }
    assert.equal(run("export A=1", {})("A"), "1")
    assert.equal(run("read -r A B", { A: "1", B: "2", C: "3" })("B"), null)
    assert.equal(run("read -r A B", { A: "1", B: "2", C: "3" })("C"), "3")
    assert.equal(run("unset A", { A: "1" })("A"), null)
    assert.equal(run("for A in 1 2", { A: "1" })("A"), null)
    assert.equal(run("printf -v A x", { A: "1" })("A"), null)
    assert.equal(run("getopts ab A", { A: "1" })("A"), null)
    assert.equal(run("mapfile -t A", { A: "1" })("A"), null)
    assert.equal(run("let A=2", { A: "1", B: "2" })("B"), null)
  })

  test("scan marks an append, an input file, the operator before a command and ((…))", () => {
    const [first, second, third] = CommitHygiene.scan("a >> log < in.txt && b; c")
    assert.equal(first.outputs[0].append, true)
    assert.equal(first.source.text, "in.txt")
    assert.equal(first.lead, undefined)
    assert.equal(second.lead, "&&")
    assert.equal(third.lead, undefined)
    const leads = CommitHygiene.scan("a || b | c & d").map((step) => step.lead)
    assert.deepEqual(leads, [undefined, "||", "|", "&"])
    const kinds = CommitHygiene.scan("((A = 1)); ( (b) )").map((step) => step.kind)
    assert.deepEqual(kinds, ["arithmetic", "open", "open", "command", "close", "close"])
  })

  test("invocation keeps a path program and what env -S splits", () => {
    const made = (command) => CommitHygiene.invocation(CommitHygiene.scan(command)[0].words)
    assert.equal(made("./tools/run.sh a").word.text, "./tools/run.sh")
    assert.equal(made("run a").word, undefined)
    assert.deepEqual(made("env -S 'git add -A'").scripts, ["git add -A"])
    assert.deepEqual(made("env --split-string='a b' -u X c").scripts, ["a b '-u' 'X' 'c'"])
    assert.deepEqual(made("env -S 'a b' c").scripts, ["a b 'c'"])
    assert.equal(made("env -S 'git add -A'").name, "env")
    assert.equal(made("env -i A=1"), null)
    assert.equal(made("A=1 run").assigns[0].text, "A=1")
    assert.equal(made("git-add -A").name, "git-add")
    assert.equal(made("$PM add zod").dynamic, true)
    assert.deepEqual(CommitHygiene.splitStrings(CommitHygiene.scan("x -iS'a b'")[0].words), ["a b"])
  })

  test("gitInvocation collects -c and --config-env values", () => {
    const git = (command) =>
      CommitHygiene.gitInvocation(CommitHygiene.scan(command)[0].words.slice(1))
    const made = git("git -c alias.a=b --config-env=alias.c=E --config-env alias.d=F -C x a y")
    assert.deepEqual(
      made.configs.map((config) => [config.text, config.env]),
      [
        ["alias.a=b", false],
        ["alias.c=E", true],
        ["alias.d=F", true],
      ],
    )
    assert.equal(made.sub, "a")
    assert.equal(made.at, 7)
  })

  test("aliasValue reads -c first, then the command's own git config", () => {
    const value = (command, aliases = {}) => {
      const git = CommitHygiene.gitInvocation(CommitHygiene.scan(command)[0].words.slice(1))
      const made = { aliases: new Map(Object.entries(aliases)), lookups: new Map() }
      return CommitHygiene.aliasValue(git, "/nowhere", false, made)
    }
    assert.equal(value("git -c alias.aa='add -A' aa"), "add -A")
    assert.equal(value("git -c ALIAS.AA=x -c alias.aa=y aa"), "y")
    assert.equal(value('git -c "alias.aa=$V" aa'), null)
    assert.equal(value("git --config-env=alias.aa=V aa"), null)
    assert.equal(value('git -c "$C" aa'), null)
    assert.equal(value("git -c include.path=x aa"), null)
    assert.equal(value("git -c core.pager=cat aa"), undefined)
    assert.equal(value("git aa", { aa: "add -A" }), "add -A")
    assert.equal(value("git aa", { aa: null }), null)
    assert.equal(value("git aa"), undefined)
  })

  test("noteAlias records the aliases a git config call defines", () => {
    const noted = (command) => {
      const made = { aliases: new Map(), reconfigured: null }
      const args = CommitHygiene.scan(command)[0].words.slice(2)
      const denial = CommitHygiene.noteAlias(args, "/work/app", true, [scope()], made)
      return [[...made.aliases.entries()], made.reconfigured, denial]
    }
    assert.deepEqual(noted("git config alias.aa 'add -A'"), [[["aa", "add -A"]], null, null])
    assert.deepEqual(noted("git config --global --add Alias.AA x"), [[["aa", "x"]], null, null])
    assert.deepEqual(noted("git config set -f other.cfg alias.aa x"), [[["aa", "x"]], null, null])
    assert.deepEqual(noted('git config alias.aa "$V"'), [[["aa", null]], null, null])
    assert.deepEqual(noted('git config "$K" x'), [[], "git config", null])
    assert.deepEqual(noted("git config --get alias.aa"), [[], null, null])
    assert.deepEqual(noted("git config user.name x"), [[], null, null])
  })

  test("inlineCode finds the code, the script file or stdin", () => {
    const found = (command) => {
      const { name, args } = CommitHygiene.invocation(CommitHygiene.scan(command)[0].words)
      const made = CommitHygiene.inlineCode(CommitHygiene.interpreter(name), args)
      return [made.codes, made.files.map((file) => file.text), made.stdin, made.module, made.loaded]
    }
    assert.deepEqual(found("python3 -c 'a' b"), [["a"], [], false, null, []])
    assert.deepEqual(found("python3 -u run.py x"), [[], ["run.py"], false, null, []])
    assert.deepEqual(found("python3 -m http.server"), [[], [], false, "http.server", []])
    assert.deepEqual(found("python3 -m runpy s.py"), [[], [], false, "runpy", ["s.py"]])
    assert.deepEqual(found("python3 -"), [[], [], true, null, []])
    assert.deepEqual(found("python3"), [[], [], true, null, []])
    assert.deepEqual(found("node -r ts-node/register -e 'a'"), [["a"], [], false, null, []])
    assert.deepEqual(found("node --print 'a'"), [["a"], [], false, null, []])
    assert.deepEqual(found("node run.mjs"), [[], ["run.mjs"], false, null, []])
    assert.deepEqual(found("perl -lne 'a' -e 'b' in.txt"), [["a", "b"], [], false, null, []])
    assert.deepEqual(found("perl -Mstrict run.pl"), [[], ["run.pl"], false, null, ["strict"]])
    assert.deepEqual(found("ruby -I. -rs -e 0"), [["0"], [], false, null, ["s"]])
    assert.deepEqual(found("ruby -e 'a'"), [["a"], [], false, null, []])
    assert.deepEqual(found("deno eval 'a'"), [["a"], [], false, null, []])
    assert.deepEqual(found("deno run a.ts"), [[], ["a.ts"], false, null, []])
    assert.deepEqual(found("awk -F: '{ a }' in.txt"), [["{ a }"], [], false, null, []])
    assert.deepEqual(found("awk -f prog.awk in.txt"), [[], ["prog.awk"], false, null, []])
    assert.deepEqual(found("lua -e 'a'"), [["a"], [], false, null, []])
    assert.equal(CommitHygiene.interpreter("python3.12").comment, "#")
    assert.equal(CommitHygiene.interpreter("pnpm"), null)
  })

  test("codeCommands pulls shell commands and argument lists out of program text", () => {
    const commands = (code, comment = "#") => CommitHygiene.codeCommands(code, comment)
    assert.deepEqual(commands('os.system("git add -A && git commit -m x")'), [
      "git add -A && git commit -m x",
    ])
    assert.deepEqual(commands('run(["git", "add", "-A"], cwd=repo)'), ["git 'add' '-A'"])
    assert.deepEqual(commands('spawnSync("git", ["add", "a b"], { cwd })', "//"), [
      "git 'add' 'a b'",
    ])
    assert.deepEqual(commands('system("git", "commit", "-m", msg); other("x")'), [
      "git 'commit' '-m' $X",
    ])
    assert.deepEqual(commands('execFileSync("git", args)', "//"), ["git $X"])
    assert.deepEqual(commands('["/usr/bin/git", "add", *files]'), ["git 'add' $X"])
    assert.deepEqual(commands('os.system("git " + "add " + name)'), ["git add $X"])
    assert.deepEqual(commands('os.system("git " + cmd)'), ["git $X"])
    assert.deepEqual(commands('os.system("git add %s" % name)'), ["git add %s$X"])
    assert.deepEqual(commands('"git add" " -A"'), ["git add -A"])
    assert.deepEqual(commands("# don't run 'git add -A'\nrun(['git', 'status'])"), ["git 'status'"])
    assert.deepEqual(commands("// it's 'git add -A'\nrun(`git status`)", "//"), ["git status"])
    assert.deepEqual(commands("x = '''git\nadd -A'''"), ["git\nadd -A"])
    assert.deepEqual(commands('print("no command here")'), [])
    assert.equal(CommitHygiene.quoted("it's"), "'it'\\''s'")
  })

  test("diskText reads only a small regular text file", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-"))
    roots.push(dir)
    writeFileSync(path.join(dir, "a.sh"), "git status\n")
    writeFileSync(path.join(dir, "b.bin"), "a\0b")
    writeFileSync(path.join(dir, "big.sh"), "#".repeat(CommitHygiene.SCRIPT_MAX + 1))
    assert.equal(CommitHygiene.diskText(path.join(dir, "a.sh")), "git status\n")
    assert.equal(CommitHygiene.diskText(path.join(dir, "b.bin")), null)
    assert.equal(CommitHygiene.diskText(path.join(dir, "big.sh")), null)
    assert.equal(CommitHygiene.diskText(dir), null)
    assert.equal(CommitHygiene.diskText(path.join(dir, "none.sh")), null)
  })

  test("leading lists the assignments before a program", () => {
    const made = (command) => {
      const { found, wrapped } = CommitHygiene.leading(CommitHygiene.scan(command)[0].words)
      return [found.map((word) => word.text), wrapped]
    }
    assert.deepEqual(made("A=1 B=2 run C=3"), [["A=1", "B=2"], false])
    assert.deepEqual(made("then A=1"), [["A=1"], false])
    assert.deepEqual(made("run A=1"), [[], false])
    assert.deepEqual(made("sudo A=1 run"), [["A=1"], true])
    assert.deepEqual(made("env -u X"), [[], true])
  })
})

describe("git hidden behind encoding, code, functions and expansions", () => {
  const root = Fixture.repo(
    { "README.md": "# Demo\n", "src/app.ts": "export {}\n", "docs/a.md": "# A\n" },
    ["README.md", "src/app.ts", "docs/a.md"],
  )
  Fixture.git(root, ["commit", "-q", "-m", "init", "--no-verify"])
  writeFileSync(path.join(root, ".env.local"), "TOKEN=placeholder\n")
  writeFileSync(path.join(root, "src/b.ts"), "export {}\n")
  writeFileSync(path.join(root, "src/c.ts"), "export {}\n")
  writeFileSync(path.join(root, "src/app.ts"), "export const a = 1\n")

  for (const command of [
    `perl -e 'open F,">s.sh"; print F "g"."it add -A\\ngit commit -q -m x\\n"' ; sh s.sh`,
    'E=.env.local; git add -f "$(echo $E)" && git commit -qm x',
    'E=.env.local; git add -f "$E" && git commit -qm x',
    `python3 -c 'import subprocess as s; s.run([chr(103)+"it","add","-A"])'`,
    `node -e 'require("child_process").execSync(String.fromCharCode(103)+"it add -A && git commit -q -m x")'`,
    `node -e 'require("child_process").execSync("git "+["add","-A"].join(" "))'`,
    `node -e 'const cp=require("child_process"); const cmd="git"; cp.execFileSync(cmd, ["add", "-A"])'`,
    `printf 'system("git add -A && git commit -q -m x");\\n' > s.pl; perl -e 'do "./s.pl"'`,
    `printf 'system("git add -A")\\n' > s.rb; ruby -I. -rs -e 0`,
    `printf 'import os\\nos.system("git add -A")\\n' > s.py; python3 -m runpy s.py`,
    `osascript -e 'do shell script "g" & "it add -A"'`,
    "lua -e 'os.execute([[git add -A]])'",
    "env -S 'git add -A'",
    'g() { git "$@"; }; g add -A',
    "for i in 1 2; do git add -A; done",
    "trap 'git add -A' EXIT",
    "git -c alias.x='!git add -A' x",
    "git-add -A",
    "$(".repeat(210) + "git add -A" + ")".repeat(210),
  ]) {
    test(`refuses ${command.slice(0, 80)}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /refused by ts-house-rules commit hygiene/)
    })
  }

  for (const command of [
    "echo Z2l0IGFkZA== | base64 -d | sh",
    'eval "$(echo Z2l0 | base64 --decode)"',
    "echo Z2l0IGFkZA== | base64 -d > s.sh; sh s.sh",
  ]) {
    test(`says the text is decoded only when the command runs: ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /decoded only when\s+the command\s+runs/)
    })
  }

  test("says it cannot read a program named by an expansion beside held git text", () => {
    const result = Fixture.run("X='git add -A'; $UNKNOWN_PROGRAM", root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /cannot\s+read/)
  })

  test("says it nests expansions too deeply to read", () => {
    const result = Fixture.run("$(".repeat(210) + "git add -A" + ")".repeat(210), root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /nests\s+expansions\s+too\s+deeply/)
  })

  for (const command of [
    "echo aGk= | base64 -d > out.txt",
    `node -e 'require("child_process").execFileSync("yarn", ["add", "-D", "zod"])'`,
    `python3 -c 'import subprocess; subprocess.run(["pnpm","add","."])'`,
    `python3 -c 'print("use git add -A" + x)'`,
    `node -e 'console.log(require("fs").readFileSync("README.md","utf8").includes("git add -A"))'`,
    "git add src/b.ts",
    "git add src/{b,c}.ts && git commit -m x",
    'echo "git add -A" > notes.txt',
    'grep -r "git add -A" docs',
  ]) {
    test(`allows ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 0, result.stderr)
    })
  }
})

describe("CommitHygiene: secret names", () => {
  const read = (text) => () => text
  const token = (value) => read(`//registry.example/:_authToken=${value}\n`)

  for (const file of [
    ".env.example",
    ".env.local.example",
    ".env.production.sample",
    ".env.d.ts",
  ]) {
    test(`${file} is not a secret`, () => {
      assert.equal(CommitHygiene.secretReason(file, read("")), null)
    })
  }

  test(".env.local is a secret", () => {
    assert.equal(CommitHygiene.secretReason(".env.local", read("")), "environment file")
  })

  test("an .npmrc is a secret only when it holds a literal token", () => {
    assert.equal(CommitHygiene.secretReason(".npmrc", token("")), null)
    assert.equal(CommitHygiene.secretReason(".npmrc", token("${NPM_TOKEN}")), null)
    assert.equal(
      CommitHygiene.secretReason(".npmrc", token("npm_placeholderplaceholder")),
      ".npmrc with a registry token",
    )
  })
})

describe("CommitHygiene: helpers for hidden commands", () => {
  beforeEach(() => {
    CommitHygiene.started = Date.now()
  })

  const word = (text) =>
    CommitHygiene.scan(`x ${text}`)
      .filter((step) => step.kind === "command")
      .at(-1).words[1]

  test("holds reads text that names a git add, stage or commit", () => {
    assert.equal(CommitHygiene.holds("git add -A"), true)
    assert.equal(CommitHygiene.holds("git\\ncommit"), true)
    assert.equal(CommitHygiene.holds("git status"), false)
    assert.equal(CommitHygiene.holds("echo hi"), false)
  })

  test("joiner tells a token that glues two strings", () => {
    assert.equal(CommitHygiene.joiner(undefined), false)
    assert.equal(CommitHygiene.joiner({ kind: "mark", text: "+" }), true)
    assert.equal(CommitHygiene.joiner({ kind: "other", text: "&" }), true)
    assert.equal(CommitHygiene.joiner({ kind: "mark", text: "," }), false)
    assert.equal(CommitHygiene.joiner({ kind: "string", text: "+" }), false)
  })

  test("isFile is true for a regular file only", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-"))
    roots.push(dir)
    writeFileSync(path.join(dir, "a.sh"), "echo hi\n")
    assert.equal(CommitHygiene.isFile(path.join(dir, "a.sh")), true)
    assert.equal(CommitHygiene.isFile(dir), false)
    assert.equal(CommitHygiene.isFile(path.join(dir, "none.sh")), false)
  })

  test("onPath looks for a git-<name> program on PATH", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "commit-hygiene-"))
    roots.push(dir)
    writeFileSync(path.join(dir, "git-placeholder"), "")
    const saved = process.env.PATH
    process.env.PATH = dir
    try {
      assert.equal(CommitHygiene.onPath("placeholder"), true)
      assert.equal(CommitHygiene.onPath("other"), false)
    } finally {
      process.env.PATH = saved
    }
  })

  test("braces expands a simple {a,b} word and leaves the rest alone", () => {
    const texts = (text) => CommitHygiene.braces(word(text)).map((made) => made.text)
    assert.deepEqual(texts("src/{a,b}.ts"), ["src/a.ts", "src/b.ts"])
    assert.deepEqual(texts("src/{a}.ts"), ["src/{a}.ts"])
    assert.deepEqual(texts("{a,$X}.ts"), ["{a,$X}.ts"])
    assert.deepEqual(texts("src/a.ts"), ["src/a.ts"])
    assert.equal(CommitHygiene.braces(word("{a,b}*.ts"))[0].glob, true)
  })

  test("splitCommandLine splits on blanks and honours quotes and escapes", () => {
    assert.deepEqual(CommitHygiene.splitCommandLine(`git add "a b" 'c d' e\\ f`), [
      "git",
      "add",
      "a b",
      "c d",
      "e f",
    ])
    assert.deepEqual(CommitHygiene.splitCommandLine(""), [])
    assert.deepEqual(CommitHygiene.splitCommandLine('a"" b'), ["a", "b"])
  })

  test("codeTokens turns program text into strings, marks and other words", () => {
    const kinds = (code, comment = "#") =>
      CommitHygiene.codeTokens(code, comment).map((token) => `${token.kind}:${token.text}`)
    assert.deepEqual(kinds('run(["git", "add"])'), [
      "other:run",
      "mark:(",
      "mark:[",
      "string:git",
      "mark:,",
      "string:add",
      "mark:]",
      "mark:)",
    ])
    assert.deepEqual(kinds('"g" + "it"'), ["string:git"])
    assert.deepEqual(kinds("# 'note'\nrun"), ["mark:\n", "other:run"])
  })

  test("codeCommands reads the shell text out of a call", () => {
    assert.deepEqual(CommitHygiene.codeCommands('os.system("git add -A")', "#"), ["git add -A"])
    assert.deepEqual(CommitHygiene.codeCommands('print("hello")', "#"), [])
  })

  test("take hands over the unread program once, blind refuses only with held text", () => {
    const made = { unread: "the file s.sh" }
    assert.equal(CommitHygiene.take(made), "the file s.sh")
    assert.equal(made.unread, null)
    assert.equal(CommitHygiene.take(made), null)
    assert.equal(CommitHygiene.blind({ held: null, encoded: false }, "the file s.sh"), null)
    assert.equal(CommitHygiene.blind({ held: "a word", encoded: false }, null), null)
  })

  test("blind says why the hook cannot read what runs", () => {
    const held = CommitHygiene.blind({ held: "the variable X", encoded: false }, "the file s.sh")
    assert.equal(held.deny, true)
    assert.match(held.reason, /cannot\s+read/)
    const encoded = CommitHygiene.blind({ held: null, encoded: true }, "the file s.sh")
    assert.match(encoded.reason, /decoded only when\s+the command\s+runs/)
  })

  test("supplied tells whether a program is handed text through {}", () => {
    const given = (command, appends = false) => {
      const { name, args } = CommitHygiene.invocation(CommitHygiene.scan(command)[0].words)
      return CommitHygiene.supplied(name, args, appends)
    }
    assert.equal(given("python3 -c 'x {}'"), true)
    assert.equal(given("python3 run.py"), false)
    assert.equal(given("tool {}"), true)
    assert.equal(given("tool a"), false)
    assert.equal(given("tool", true), true)
  })

  test("failure refuses only a command that mentions git", () => {
    const raw = (command) => JSON.stringify({ tool_input: { command } })
    assert.equal(CommitHygiene.failure(raw("git add -A")).deny, true)
    assert.match(CommitHygiene.failure(raw("git add -A")).reason, /hook failed/)
    assert.deepEqual(CommitHygiene.failure(raw("ls")), { deny: false })
    assert.deepEqual(CommitHygiene.failure("not json"), { deny: false })
  })
})

describe("CommitHygiene: review fixes", () => {
  const repo = Fixture.repo({ "src/b.ts": "export {}\n", ".env": "TOKEN=placeholder\n" }, [])
  Fixture.git(repo, ["add", "--", "src/b.ts", ".env"])
  Fixture.git(repo, ["commit", "-q", "-m", "init", "--no-verify"])
  mkdirSync(path.join(repo, "docs"))
  writeFileSync(path.join(repo, "docs/.env.md"), "notes\n")
  const dirty = Fixture.repo({ ".env": "TOKEN=placeholder\n", "src/b.ts": "export {}\n" }, [])
  Fixture.git(dirty, ["add", "--", ".env", "src/b.ts"])
  Fixture.git(dirty, ["commit", "-q", "-m", "init", "--no-verify"])
  writeFileSync(path.join(dirty, ".env"), "TOKEN=placeholder2\n")
  const chain = "f1(){ f2; }; f2(){ f3; }; f3(){ f4; }; f4(){ f5; }; f5(){ git add .; }; f1"

  test("a long run of arithmetic openers is refused quickly", () => {
    const started = Date.now()
    const result = CommitHygiene.check(`git add -A; echo ${"$((".repeat(24)}`, repo, repo)
    assert.equal(result.deny, true)
    assert.ok(Date.now() - started < 2000)
  })

  test("a long run of arithmetic openers without a blanket add finishes quickly", () => {
    const started = Date.now()
    const result = CommitHygiene.check(`echo ${"$((".repeat(22)} git`, repo, repo)
    assert.equal(result.deny, false)
    assert.ok(Date.now() - started < 2000)
  })

  for (const command of [
    "git add --no-ignore-rem",
    "yes | git add --patc; git commit -m x",
    "git add --edi; git commit -m x",
    "fish -c 'git add -A'",
    "tmux send-keys 'git add -A' Enter",
    "screen -X stuff 'git add -A'",
    "expect -c 'spawn git add -A'",
  ]) {
    test(`refuses ${command}`, () => {
      assert.equal(CommitHygiene.check(command, repo, repo).deny, true)
    })
  }

  for (const command of [
    "yes | git commit --patc -m x",
    "git commit --inter -m x",
    "git commit --al -m x",
  ]) {
    test(`refuses an abbreviated option: ${command}`, () => {
      assert.equal(CommitHygiene.check(command, dirty, dirty).deny, true)
    })
  }

  test("refuses a function chain that is too deep", () => {
    const result = CommitHygiene.check(chain, repo, repo)
    assert.equal(result.deny, true)
    assert.match(result.reason, /too\s+deeply/)
  })

  test("refuses blanket staging in a shorter chain", () => {
    const short = "f1(){ f2; }; f2(){ f3; }; f3(){ f4; }; f4(){ git add .; }; f1"
    const result = CommitHygiene.check(short, repo, repo)
    assert.equal(result.deny, true)
    assert.match(result.reason, /Blanket staging/)
  })

  for (const command of [
    "retry(){ pnpm test || retry; }; retry; git add src/b.ts",
    "echo $((1+2)) && git add src/b.ts",
    "git commit --amend --no-edit",
    "git commit --allow-empty -m x",
    "git add --intent-to-add src/b.ts",
    "git add docs/.env.md && git commit -m x",
  ]) {
    test(`allows ${command}`, () => {
      assert.equal(CommitHygiene.check(command, repo, repo).deny, false)
    })
  }

  test("documentation named like an environment file is not a secret", () => {
    const read = () => ""
    assert.equal(CommitHygiene.secretReason(".env.md", read), null)
    assert.equal(CommitHygiene.secretReason(".env.mdx", read), null)
    assert.equal(CommitHygiene.secretReason(".env.ts", read), "environment file")
    assert.equal(CommitHygiene.secretReason(".env.local", read), "environment file")
  })
})
