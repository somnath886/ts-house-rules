import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { HouseCommitCheckCli } from "./commit-cli.mjs"

const BIN = fileURLToPath(new URL("../bin/house-commit-check.mjs", import.meta.url))
const IDENTITY = {
  GIT_AUTHOR_NAME: "Test User 1",
  GIT_AUTHOR_EMAIL: "user1@mail.example",
  GIT_COMMITTER_NAME: "Test User 1",
  GIT_COMMITTER_EMAIL: "user1@mail.example",
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: "1",
}
const inherited = Object.keys(process.env).filter((name) => name.startsWith("GIT_"))
const saved = Object.fromEntries(inherited.map((name) => [name, process.env[name]]))
const fixtures = []

const temp = () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "house-commit-")))
  fixtures.push(root)
  return root
}
const put = (root, rel, text = "x\n") => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
  fs.writeFileSync(path.join(root, rel), text)
}
const git = (root, ...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
const repo = (files = { "src/a.ts": "export const a = 1\n" }) => {
  const root = temp()
  git(root, "init", "-q", "-b", "main")
  for (const [rel, text] of Object.entries(files)) put(root, rel, text)
  git(root, "add", "--", ...Object.keys(files))
  git(root, "commit", "-q", "-m", "first")
  return root
}
const hook = (root, line = `"${process.execPath}" "${BIN}"`) => {
  const file = path.join(git(root, "rev-parse", "--absolute-git-dir").trim(), "hooks/pre-commit")
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `#!/bin/sh\n${line}\n`, { mode: 0o755 })
}
const commit = (root, ...args) => {
  const result = spawnSync("git", ["commit", "-m", "next", ...args], {
    cwd: root,
    encoding: "utf8",
  })
  return { code: result.status, err: result.stderr }
}
const run = async (cwd, ...argv) => {
  const out = []
  const err = []
  const io = { out: (text) => out.push(text), err: (text) => err.push(text), cwd }
  const code = await HouseCommitCheckCli.main(argv, io)
  return { code, out: out.join("\n"), err: err.join("\n") }
}

beforeAll(() => {
  for (const name of inherited) delete process.env[name]
  Object.assign(process.env, IDENTITY)
})

afterAll(() => {
  for (const name of Object.keys(IDENTITY)) delete process.env[name]
  Object.assign(process.env, saved)
  for (const root of fixtures) fs.rmSync(root, { recursive: true, force: true })
})

describe("HouseCommitCheckCli.main", () => {
  it("prints help and refuses bad arguments", async () => {
    expect(await run(".", "-h")).toEqual({ code: 0, out: HouseCommitCheckCli.USAGE, err: "" })
    expect((await run(".", "--config")).err).toContain("--config needs a value")
    const unknown = await run(".", "--root")
    expect(unknown.code).toBe(2)
    expect(unknown.err).toContain("unknown argument: --root")
  })
  it("checks what is staged, not what is on disk", async () => {
    const root = repo()
    put(root, ".env")
    expect((await run(root)).code).toBe(0)
    git(root, "add", ".env")
    fs.rmSync(path.join(root, ".env"))
    const result = await run(root)
    expect(result.code).toBe(1)
    expect(result.err).toContain("  .env (environment file)")
  })
  it("reads the staged .npmrc, not the one on disk", async () => {
    const root = repo()
    put(root, ".npmrc", "//registry.example/:_authToken=abc\n")
    git(root, "add", ".npmrc")
    put(root, ".npmrc", "save-exact=true\n")
    expect((await run(root)).err).toContain(".npmrc with a registry token")
  })
  it("checks the first commit of a repository", async () => {
    const root = temp()
    git(root, "init", "-q")
    expect((await run(root)).code).toBe(0)
    put(root, "server.key")
    git(root, "add", "server.key")
    expect((await run(root)).code).toBe(1)
  })
  it("sees a renamed and a changed file, and lets a deletion through", async () => {
    const root = repo({ notes: "a\nb\nc\nd\n", ".env": "A=1\n" })
    expect((await run(root)).code).toBe(0)
    git(root, "mv", "notes", ".env.local")
    expect((await run(root)).err).toContain(".env.local")
    git(root, "reset", "-q", "--hard")
    put(root, ".env", "A=2\n")
    git(root, "add", ".env")
    expect((await run(root)).code).toBe(1)
    git(root, "rm", "-q", "-f", ".env")
    expect((await run(root)).code).toBe(0)
  })
  it("checks every tracked file with --all", async () => {
    const root = repo({ "a.ts": "x\n", "deep/b.har": "{}\n" })
    expect((await run(root)).code).toBe(0)
    const result = await run(root, "--all")
    expect(result.code).toBe(1)
    expect(result.err).toContain("deep/b.har (matches commitHygiene.blocked: **/*.har)")
    expect(result.err).toContain("git rm --cached")
  })
  it("uses the config at the repository root from any folder, or the one named", async () => {
    const root = repo({
      "house.config.mjs": "export default { commitHygiene: { allowed: ['.env.test'] } }\n",
      "apps/web/own.mjs": "export default { commitHygiene: { blocked: ['*.csv'] } }\n",
    })
    put(root, ".env.test")
    put(root, "a.csv")
    git(root, "add", ".env.test", "a.csv")
    const web = path.join(root, "apps/web")
    expect((await run(web)).code).toBe(0)
    const named = await run(web, "--config", "own.mjs")
    expect(named.err).toContain(".env.test (environment file)")
    expect(named.err).toContain("a.csv (matches commitHygiene.blocked: *.csv)")
  })
  it("fails when it cannot check: no repository, a broken index or a bad config", async () => {
    const outside = await run(temp())
    expect(outside.code).toBe(2)
    expect(outside.err).toContain("git rev-parse failed")
    const root = repo()
    fs.writeFileSync(path.join(root, ".git/index"), "broken")
    expect((await run(root)).code).toBe(2)
    const config = repo({ "house.config.mjs": "export default { commitHygiene: { block: [] } }\n" })
    const bad = await run(config)
    expect(bad.code).toBe(2)
    expect(bad.err).toContain('unknown key "commitHygiene.block"')
  })
  it("escapes control characters in a file name", () => {
    expect(HouseCommitCheckCli.printable("a\u001b[2Kb")).toBe('"a\\u001b[2Kb"')
    expect(HouseCommitCheckCli.printable("é b")).toBe("é b")
  })
  it("starts no program the repository's git config names", async () => {
    const root = repo()
    const mark = path.join(root, "ran")
    const program = path.join(root, "program.sh")
    fs.writeFileSync(program, `#!/bin/sh\ntouch "${mark}"\ncat "$1"\n`, { mode: 0o755 })
    git(root, "config", "diff.external", program)
    git(root, "config", "diff.own.textconv", program)
    git(root, "config", "filter.own.smudge", program)
    put(root, ".gitattributes", "* diff=own filter=own\n")
    put(root, ".npmrc", "_authToken=abc\n")
    git(root, "add", ".gitattributes", ".npmrc")
    git(root, "config", "core.fsmonitor", program)
    expect((await run(root)).code).toBe(1)
    expect((await run(root, "--all")).code).toBe(1)
    expect(fs.existsSync(mark)).toBe(false)
  })
})

describe("house-commit-check as a pre-commit hook", () => {
  it("stops a commit however the file was staged", () => {
    const root = repo({ "src/a.ts": "a\n", "certs/ca.pem": "a\n" })
    hook(root)
    put(root, "src/a.ts", "b\n")
    expect(commit(root, "-a").code).toBe(0)
    put(root, "certs/ca.pem", "b\n")
    expect(commit(root, "-a").err).toContain("certs/ca.pem")
    expect(commit(root, "certs/ca.pem").code).toBe(1)
    git(root, "restore", "certs/ca.pem")
    put(root, ".env")
    execFileSync("sh", ["-c", "G=git; $G add -A"], { cwd: root })
    expect(commit(root).err).toContain(".env (environment file)")
    expect(git(root, "rev-list", "--count", "HEAD").trim()).toBe("2")
  })
  it("checks only the named paths of a partial commit", () => {
    const root = repo()
    hook(root)
    put(root, "src/a.ts", "b\n")
    put(root, ".env")
    git(root, "add", ".env")
    expect(commit(root, "src/a.ts").code).toBe(0)
    expect(commit(root).code).toBe(1)
  })
  it("finds the root config from a subfolder of a linked worktree", () => {
    const root = repo({
      "house.config.mjs": "export default { commitHygiene: { allowed: ['.env.test'] } }\n",
      "apps/web/a.ts": "a\n",
    })
    hook(root, `cd apps/web && "${process.execPath}" "${BIN}"`)
    const linked = path.join(temp(), "linked")
    git(root, "worktree", "add", "-q", linked)
    for (const dir of [root, linked]) {
      put(dir, ".env.test")
      git(dir, "add", ".env.test")
      expect(commit(dir)).toMatchObject({ code: 0 })
      put(dir, "server.key")
      git(dir, "add", "server.key")
      expect(commit(dir).err).toContain("server.key (key file)")
    }
  })
})
