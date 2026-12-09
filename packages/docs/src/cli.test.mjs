import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DocsBaseline } from "./docs-baseline.mjs"
import { DocsCli } from "./cli.mjs"

let root
let lines

const BASELINE = "house-docs-baseline.json"
const CONST_DOC = (file, name) =>
  `# ${file}\n\nLayer: test.\n\n## Constants\n\n\`\`\`ts\nconst ${name}: 1\n\`\`\`\n`
const BARE = {
  all: false,
  updateBaseline: false,
  allowGrow: false,
  help: false,
  root: null,
  config: null,
}

const write = (file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), text)
}
const io = () => ({
  cwd: root,
  log: (line) => lines.push(line),
  error: (line) => lines.push(`error: ${line}`),
})
const run = async (...argv) => {
  lines = []
  return DocsCli.run(argv, io())
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "docs-cli-"))
  write("src/a.ts", "export const a = 1\n")
  write("src/a.md", CONST_DOC("a.ts", "a"))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("DocsCli.parse", () => {
  it("reads the switches and the root", () => {
    expect(DocsCli.parse([])).toEqual(BARE)
    expect(DocsCli.parse(["--root", "packages/x"])).toEqual({ ...BARE, root: "packages/x" })
    expect(DocsCli.parse(["--config", "c.mjs"])).toEqual({ ...BARE, config: "c.mjs" })
    expect(DocsCli.parse(["--all", "--update-baseline", "--allow-grow"])).toMatchObject({
      all: true,
      updateBaseline: true,
      allowGrow: true,
    })
    expect(DocsCli.parse(["-h"]).help).toBe(true)
  })

  it("rejects unknown flags, a missing root and --allow-grow alone", () => {
    for (const argv of [
      ["check"],
      ["--watch"],
      ["--root"],
      ["--root", "--all"],
      ["--config"],
      ["--allow-grow"],
    ]) {
      expect(() => DocsCli.parse(argv)).toThrow(DocsCli.USAGE)
    }
  })
})

describe("DocsCli.run", () => {
  it("prints the usage and exits 2 on bad arguments, 0 on --help", async () => {
    expect(await run("nope")).toBe(2)
    expect(lines).toEqual([`error: ${DocsCli.USAGE}`])
    expect(await run("--help")).toBe(0)
    expect(lines).toEqual([DocsCli.USAGE])
  })

  it("passes on a clean tree and fails on a stale heading", async () => {
    expect(await run()).toBe(0)
    expect(lines).toEqual(["house-docs: ok"])
    write("src/a.md", `${CONST_DOC("a.ts", "a")}\n## \`b\`\n\nGone.\n`)
    expect(await run()).toBe(1)
    expect(lines).toEqual([
      "stale src/a.md b: the heading names nothing the source exports",
      "house-docs: 1 finding(s) in 1 doc(s); 1 new or worse, 0 fixed but still baselined",
      "  by rule: stale 1",
      "  baselined docs: 0",
      "house-docs: 1 problem(s)",
    ])
  })

  it("fails on every tree problem, one line each", async () => {
    write("src/a.ts", "export const a = 1\nexport class Store { static of() {} }\n")
    write("src/b.ts", "export const b = 1\n")
    write("src/c.md", "# c.ts\n")
    write("src/d.ts", "export const d = 1\n")
    write("src/d.mts", "export const d = 1\n")
    write("src/d.md", CONST_DOC("d.ts", "d"))
    expect(await run()).toBe(1)
    expect(lines.slice(0, 6)).toEqual([
      "nodoc src/b.md b.ts: the source has no sibling doc",
      "orphan src/c.md c.md: no source shares its name",
      "dup src/d.md d.mts,d.ts: sources share one base name and one doc; keep one per directory",
      "undoc src/a.md Store: export has no section and is not in the `## Constants` block",
      "undoc src/a.md Store.of: public method never named in a backtick span",
      "house-docs: 5 finding(s) in 4 doc(s); 4 new or worse, 0 fixed but still baselined",
    ])
    expect(lines.at(-1)).toBe("house-docs: 4 problem(s)")
  })

  it("reports orphans in the headings format only in the orphan dirs, and baselines them", async () => {
    const headingsDoc = (file, name) => `# ${file}\n\n## \`${name}\`\n\nThe ${name} value.\n`
    write("src/a.md", headingsDoc("a.ts", "a"))
    write("src/kit/b.ts", "export const b = 1\n")
    write("src/kit/b.md", headingsDoc("b.ts", "b"))
    write("src/kit/gone.md", "# gone.ts\n")
    write("src/kit/deep/lost.md", "# lost.ts\n")
    write("src/kit/only.test.ts", "export {}\n")
    write("src/kit/only.md", "# only.ts\n")
    write("src/kit/README.md", "# Kit\n")
    write("src/loose.md", "# loose.ts\n")
    write("docs/kit/guide.md", "# Guide\n")
    write("none.config.mjs", 'export default { docs: { format: "headings" } }\n')
    write(
      "kit.config.mjs",
      'export default { docs: { format: "headings", orphanDirs: ["src/kit", "docs"] } }\n',
    )
    expect(await run("--config", "none.config.mjs")).toBe(0)
    write("house.config.mjs", 'export { default } from "./kit.config.mjs"\n')
    expect(await run()).toBe(1)
    expect(lines.slice(0, 4)).toEqual([
      "orphan src/kit/deep/lost.md lost.md: no source shares its name",
      "orphan src/kit/gone.md gone.md: no source shares its name",
      "orphan src/kit/only.md only.md: no source shares its name",
      "house-docs: 3 finding(s) in 3 doc(s); 3 new or worse, 0 fixed but still baselined",
    ])
    expect(await run("--update-baseline", "--allow-grow")).toBe(0)
    expect(DocsBaseline.read(join(root, BASELINE))).toEqual({
      "src/kit/deep/lost.md": { orphan: 1 },
      "src/kit/gone.md": { orphan: 1 },
      "src/kit/only.md": { orphan: 1 },
    })
    expect(await run()).toBe(0)
    write("src/kit/gone.ts", "export const gone = 1\n")
    write("src/kit/gone.md", headingsDoc("gone.ts", "gone"))
    expect(await run()).toBe(1)
    expect(lines[0]).toBe(
      `fixed  src/kit/gone.md: orphan 0, baseline still allows 1; run ${DocsBaseline.UPDATE}`,
    )
  })

  it("ratchets the baseline: new fails, growth needs --allow-grow, fixes must shrink it", async () => {
    write("src/f.ts", "export function f(a: number) {}\n")
    write("src/f.md", "# f.ts\n\n## `f`\n\nAdds one.\n")
    expect(await run()).toBe(1)
    expect(lines).toEqual([
      "codeblock src/f.md f: no code block with its declaration",
      "params src/f.md f: `a` not described",
      "house-docs: 2 finding(s) in 1 doc(s); 2 new or worse, 0 fixed but still baselined",
      "  by rule: codeblock 1, params 1",
      "  baselined docs: 0",
      "house-docs: 2 problem(s)",
    ])
    expect(await run("--update-baseline")).toBe(1)
    expect(lines.at(-1)).toMatch(/^house-docs: baseline not updated; 2 count\(s\) would grow/)
    expect(existsSync(join(root, BASELINE))).toBe(false)
    expect(await run("--update-baseline", "--allow-grow")).toBe(0)
    expect(lines).toContain(`house-docs: wrote ${BASELINE}`)
    expect(DocsBaseline.read(join(root, BASELINE))).toEqual({
      "src/f.md": { codeblock: 1, params: 1 },
    })
    expect(await run()).toBe(0)
    expect(lines).toEqual([
      "house-docs: 2 finding(s) in 1 doc(s); 0 new or worse, 0 fixed but still baselined",
      "  by rule: codeblock 1, params 1",
      "  baselined docs: 1 (src 1)",
      "house-docs: ok",
    ])
    expect(await run("--all")).toBe(0)
    expect(lines[0]).toBe("codeblock src/f.md f: no code block with its declaration")
    write("src/f.md", "# f.ts\n\n## `f`\n\nAdds one. `a`: the number.\n")
    expect(await run()).toBe(1)
    expect(lines[0]).toBe(
      `fixed  src/f.md: params 0, baseline still allows 1; run ${DocsBaseline.UPDATE}`,
    )
    expect(await run("--update-baseline")).toBe(0)
    expect(DocsBaseline.read(join(root, BASELINE))).toEqual({ "src/f.md": { codeblock: 1 } })
    write("src/f.md", "# f.ts\n\n## `f`\n\nAdds one.\n")
    expect(await run()).toBe(1)
    expect(lines[0]).toBe("params src/f.md f: `a` not described")
    write("src/f.ts", "export function f(a: number) {}\nexport function f2() {}\n")
    write("src/f.md", "# f.ts\n\n## `f`\n\nAdds one. `a`: one.\n\n## `f2`\n\nAdds two.\n")
    expect(await run()).toBe(1)
    expect(lines.slice(0, 3)).toEqual([
      "codeblock src/f.md f: no code block with its declaration",
      "codeblock src/f.md f2: no code block with its declaration",
      "worse  src/f.md: codeblock 2, baseline allows 1",
    ])
  })

  it("reads the root and the config's baseline path", async () => {
    write(
      "pkg/package.json",
      '{ "house": { "docs": { "roots": ["lib"], "baseline": "x/b.json" } } }',
    )
    write("pkg/lib/f.ts", "export function f(a: number) {}\n")
    write("pkg/lib/f.md", "# f.ts\n\n## `f`\n\nAdds one.\n")
    write("pkg/other/no-doc.ts", "export const z = 1\n")
    expect(await run("--root", "pkg", "--update-baseline", "--allow-grow")).toBe(0)
    expect(lines).toContain("house-docs: wrote x/b.json")
    expect(DocsBaseline.read(join(root, "pkg", "x", "b.json"))).toEqual({
      "lib/f.md": { codeblock: 1, params: 1 },
    })
  })

  it("never baselines a rule outside baselineRules: it always fails and stays out of the file", async () => {
    write(
      "house.config.mjs",
      'export default { docs: { baselineRules: ["codeblock", "params"] } }\n',
    )
    write("src/f.ts", "export function f(a: number) {}\n")
    write("src/f.md", "# f.ts\n\n## `f`\n\nAdds one.\n\n## `g`\n\nGone.\n")
    expect(await run("--update-baseline", "--allow-grow")).toBe(1)
    expect(lines[0]).toBe("stale src/f.md g: the heading names nothing the source exports")
    expect(lines.at(-1)).toBe("house-docs: 1 problem(s)")
    expect(DocsBaseline.read(join(root, BASELINE))).toEqual({
      "src/f.md": { codeblock: 1, params: 1 },
    })
    write(BASELINE, '{ "src/f.md": { "codeblock": 1, "params": 1, "stale": 1 } }\n')
    expect(await run()).toBe(1)
    expect(lines).toContain(
      `fixed  src/f.md: stale 0, baseline still allows 1; run ${DocsBaseline.UPDATE}`,
    )
    expect(lines.at(-1)).toBe("house-docs: 2 problem(s)")
  })

  it("says whether the Next guard is on when the root has a next.config", async () => {
    expect(await run()).toBe(0)
    expect(lines).toEqual(["house-docs: ok"])
    write("next.config.ts", "export default {}\n")
    expect(await run()).toBe(0)
    expect(lines).toEqual([
      "  next guard: off (next.config.ts found; set docs.next.pageExtensions to turn it on)",
      "house-docs: ok",
    ])
    write(
      "house.config.mjs",
      'export default { docs: { routes: { under: ["app"] }, next: { pageExtensions: true } } }\n',
    )
    expect(await run()).toBe(0)
    expect(lines).toEqual([
      "  next guard: on (next.config.ts serves no Markdown)",
      "house-docs: ok",
    ])
    write("next.config.ts", 'export default { pageExtensions: ["tsx", "md"] }\n')
    write("app/page.md", "# page.tsx\n")
    write("app/page.tsx", "export default function Page() {}\n")
    expect(await run()).toBe(1)
    expect(lines[0]).toBe(
      "guard app/page.md page.md: would be served as a route: next.config pageExtensions includes md",
    )
    expect(lines).toContain("  next guard: on (next.config.ts serves md)")
  })

  it("reads the config from --config, relative to the root", async () => {
    write("tools/house.mjs", 'export default { docs: { roots: ["lib"] } }\n')
    write("lib/x.ts", "export const x = 1\n")
    expect(await run("--config", "tools/house.mjs")).toBe(1)
    expect(lines[0]).toBe("nodoc lib/x.md x.ts: the source has no sibling doc")
    expect(await run("--config", "tools/none.mjs")).toBe(1)
    expect(lines).toEqual([`error: house config not found: ${join(root, "tools/none.mjs")}`])
  })

  it("reports a bad baseline or config as an error, exit 1", async () => {
    write(BASELINE, "{")
    expect(await run()).toBe(1)
    expect(lines.at(-1)).toMatch(/^error: /)
    rmSync(join(root, BASELINE))
    write("house.config.mjs", "export default { docs: { roots: 1 } }\n")
    expect(await run()).toBe(1)
    expect(lines).toEqual([
      "error: house.config.mjs: `docs.roots` must be an array of non-empty strings",
    ])
  })
})

describe("DocsCli.isMain", () => {
  it("is true for the entry script, through a symlink too, and false otherwise", () => {
    const self = fileURLToPath(import.meta.url)
    const link = join(root, "link.mjs")
    symlinkSync(self, link)
    expect(DocsCli.isMain(import.meta.url, self)).toBe(true)
    expect(DocsCli.isMain(import.meta.url, link)).toBe(true)
    expect(DocsCli.isMain(import.meta.url, join(root, "src/a.ts"))).toBe(false)
    expect(DocsCli.isMain(import.meta.url, join(root, "missing.mjs"))).toBe(false)
    expect(DocsCli.isMain(import.meta.url, undefined)).toBe(false)
  })

  it("is no bin of its own: run directly it does nothing, and `house-docs check` runs it", () => {
    const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url))
    const bin = fileURLToPath(new URL("./house-docs.mjs", import.meta.url))
    const direct = execFileSync(process.execPath, [cli, "--root", root], { encoding: "utf8" })
    expect(direct).toBe("")
    const output = execFileSync(process.execPath, [bin, "check", "--root", root], {
      encoding: "utf8",
    })
    expect(output).toBe("house-docs: ok\n")
  }, 30000)
})
