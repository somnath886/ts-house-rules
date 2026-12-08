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
import { after, describe, test } from "node:test"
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
  const root = Fixture.repo({ "src/app.ts": "export {}\n" }, [])

  for (const command of [
    "git add -A",
    "git add .",
    "git add --all",
    "git add -vA",
    "git -C sub add -- .",
    "pnpm lint && git add -A && git commit -m wip",
    "FOO=1 git add --all",
  ]) {
    test(`refuses ${command}`, () => {
      const result = Fixture.run(command, root)
      assert.equal(result.status, 2)
      assert.match(result.stderr, /Stage the paths you mean by name/)
    })
  }

  for (const command of [
    "git add src/app.ts",
    "git add -p src/app.ts",
    "git status && git diff --cached --name-only",
    'echo "git add -A"',
    "git commit -m 'explain why git add -A is refused'",
  ]) {
    test(`allows ${command}`, () => {
      assert.equal(Fixture.run(command, root).status, 0)
    })
  }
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

describe("input", () => {
  test("ignores other tools and malformed input", () => {
    assert.equal(Fixture.run("git add -A", os.tmpdir(), "Read").status, 0)
    const result = spawnSync(process.execPath, [SCRIPT], { input: "not json", encoding: "utf8" })
    assert.equal(result.status, 0)
  })
})

describe("CommitHygiene", () => {
  test("splitSegments splits on &&, ||, ;, | and newlines outside quotes", () => {
    assert.deepEqual(CommitHygiene.splitSegments("a && b || c; d | e\nf 'g; h' \"i && j\""), [
      "a",
      "b",
      "c",
      "d",
      "e",
      "f 'g; h' \"i && j\"",
    ])
  })

  test("globToRegExp", () => {
    assert.ok(CommitHygiene.globToRegExp("mocks/**").test("mocks/a/b.json"))
    assert.ok(CommitHygiene.globToRegExp("**/*.har").test("x.har"))
    assert.ok(CommitHygiene.globToRegExp("**/*.har").test("a/b/x.har"))
    assert.ok(!CommitHygiene.globToRegExp("mocks/**").test("src/mocks.ts"))
    assert.ok(CommitHygiene.globToRegExp("**/*.{csv,txt}").test("a/b.txt"))
  })

  test("commitsAll reads short flag clusters", () => {
    assert.equal(CommitHygiene.commitsAll(["-am", "msg"]), true)
    assert.equal(CommitHygiene.commitsAll(["-m", "a message"]), false)
    assert.equal(CommitHygiene.commitsAll(["-uall", "-m", "x"]), false)
    assert.equal(CommitHygiene.commitsAll(["--all"]), true)
  })

  test("blockedGlobs falls back to the defaults", () => {
    assert.deepEqual(CommitHygiene.blockedGlobs(os.tmpdir()), CommitHygiene.DEFAULT_BLOCKED)
  })
})
