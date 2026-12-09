import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export class ReleasePackages {
  static ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..")

  static TESTS = /\.test\.[cm]?[jt]sx?$/

  static FORBIDDEN = [
    /(^|\/)node_modules\//,
    /(^|\/)(eslint|house|vitest)\.config\.[cm]?js$/,
    /(^|\/)house(-docs)?-baseline\.json$/,
    /(^|\/)pnpm-(lock|workspace)\.yaml$/,
    /(^|\/)tsconfig[^/]*\.json$/,
    /(^|\/)\.[^/]+/,
  ]

  static PUBLISHED = [
    {
      name: "ts-house-rules",
      dir: ".",
      required: [
        "LICENSE",
        "README.md",
        "CHANGELOG.md",
        "package.json",
        "packages/installer/bin/ts-house-rules.mjs",
        "packages/installer/src/cli.mjs",
        "packages/kits/src/result.ts",
        "packages/kits/src/api/base.ts",
        "plugins/ts-house-rules/.claude-plugin/plugin.json",
        "plugins/ts-house-rules/rules/house-core.md",
        "plugins/ts-house-rules/rules/house-security.md",
        "plugins/ts-house-rules/rules/house-agents.md",
        "plugins/ts-house-rules/agents/opus-engineer.md",
        "plugins/ts-house-rules/scripts/commit-hygiene.mjs",
        "plugins/ts-house-rules/skills/setup/SKILL.md",
      ],
      only: [
        /^(LICENSE|README\.md|CHANGELOG\.md|package\.json)$/,
        /^packages\/installer\/(README\.md|bin\/[^/]+\.mjs|src\/[^/]+\.mjs)$/,
        /^packages\/kits\/src\//,
        /^plugins\/ts-house-rules\/(rules|skills|agents)\//,
        /^plugins\/ts-house-rules\/scripts\/commit-hygiene\.mjs$/,
        /^plugins\/ts-house-rules\/\.claude-plugin\/plugin\.json$/,
      ],
      payload: [
        /^packages\/kits\/src\//,
        /^plugins\/ts-house-rules\/\.claude-plugin\/plugin\.json$/,
      ],
    },
    {
      name: "eslint-plugin-ts-house-rules",
      dir: "packages/eslint-plugin-ts-house-rules",
      required: [
        "LICENSE",
        "README.md",
        "package.json",
        "bin/house-repo-check.mjs",
        "src/index.mjs",
        "src/plugin.mjs",
      ],
      only: [/^(LICENSE|README\.md|package\.json)$/, /^(bin|src)\/[^/]+\.(mjs|md)$/],
      payload: [],
    },
    {
      name: "@ts-house-rules/docs",
      dir: "packages/docs",
      required: [
        "LICENSE",
        "README.md",
        "package.json",
        "src/index.mjs",
        "src/house-docs.mjs",
        "src/cli.mjs",
        "src/site/index.mjs",
        "src/site/site-build.mjs",
      ],
      only: [/^(LICENSE|README\.md|package\.json)$/, /^src\/(site\/)?[^/]+\.(mjs|md)$/],
      payload: [],
    },
  ]

  static VERSIONED = [
    "package.json",
    "packages/eslint-plugin-ts-house-rules/package.json",
    "packages/docs/package.json",
    "packages/installer/package.json",
    "packages/kits/package.json",
    "packages/release/package.json",
    "plugins/ts-house-rules/.claude-plugin/plugin.json",
  ]

  static PLUGIN_META = "packages/eslint-plugin-ts-house-rules/src/plugin.mjs"

  static CHANGELOG = "CHANGELOG.md"

  static versions(root = ReleasePackages.ROOT) {
    const versions = new Map()
    for (const file of ReleasePackages.VERSIONED) {
      versions.set(file, JSON.parse(readFileSync(join(root, file), "utf8")).version)
    }
    const meta = readFileSync(join(root, ReleasePackages.PLUGIN_META), "utf8")
    versions.set(ReleasePackages.PLUGIN_META, /version: "([^"]+)"/.exec(meta)?.[1] ?? null)
    const changelog = readFileSync(join(root, ReleasePackages.CHANGELOG), "utf8")
    versions.set(ReleasePackages.CHANGELOG, /^## (\d+\.\d+\.\d+\S*)/m.exec(changelog)?.[1] ?? null)
    return versions
  }

  static manifest(spec, root = ReleasePackages.ROOT) {
    return JSON.parse(readFileSync(join(root, spec.dir, "package.json"), "utf8"))
  }

  static tarball(pkg) {
    return `${pkg.name.replace(/^@/, "").replace("/", "-")}-${pkg.version}.tgz`
  }

  static npm(spec, args, root = ReleasePackages.ROOT) {
    return execFileSync("npm", ["pack", "--json", "--ignore-scripts", ...args], {
      cwd: join(root, spec.dir),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  }

  static packed(spec, root = ReleasePackages.ROOT) {
    const [report] = JSON.parse(ReleasePackages.npm(spec, ["--dry-run"], root))
    return report.files.map((file) => file.path).sort()
  }

  static pack(spec, out, root = ReleasePackages.ROOT) {
    mkdirSync(out, { recursive: true })
    ReleasePackages.npm(spec, ["--pack-destination", out], root)
    return join(out, ReleasePackages.tarball(ReleasePackages.manifest(spec, root)))
  }

  static unpack(tarball, out) {
    mkdirSync(out, { recursive: true })
    execFileSync("tar", ["-xzf", tarball, "-C", out])
    return join(out, "package")
  }

  static targets(pkg) {
    const paths = []
    const collect = (value) => {
      if (typeof value === "string") paths.push(value)
      else if (value !== null && typeof value === "object") Object.values(value).forEach(collect)
    }
    collect(pkg.bin)
    collect(pkg.exports)
    collect(pkg.main)
    return [...new Set(paths.map((path) => path.replace(/^\.\//, "")))].sort()
  }

  static manifestProblems(spec, pkg) {
    const problems = []
    if (pkg.name !== spec.name) problems.push(`name is ${pkg.name}, expected ${spec.name}`)
    if (pkg.private === true) problems.push("private: true cannot be published")
    if (pkg.publishConfig?.access !== "public") problems.push("publishConfig.access is not public")
    if (typeof pkg.license !== "string") problems.push("no license")
    if (typeof pkg.repository?.url !== "string") problems.push("no repository.url")
    if (typeof pkg.engines?.node !== "string") problems.push("no engines.node")
    if (!Array.isArray(pkg.files)) problems.push("no files list")
    if (ReleasePackages.targets(pkg).length === 0) problems.push("no bin, exports or main")
    return problems
  }

  static fileProblems(spec, pkg, files) {
    const problems = []
    const listed = new Set(files)
    const isPayload = (file) => spec.payload.some((pattern) => pattern.test(file))
    for (const file of [...spec.required, ...ReleasePackages.targets(pkg)]) {
      if (!listed.has(file)) problems.push(`missing ${file}`)
    }
    for (const file of files) {
      if (!spec.only.some((pattern) => pattern.test(file))) problems.push(`unexpected ${file}`)
      if (isPayload(file)) continue
      if (ReleasePackages.TESTS.test(file)) problems.push(`test ${file}`)
      if (ReleasePackages.FORBIDDEN.some((pattern) => pattern.test(file))) {
        problems.push(`forbidden ${file}`)
      }
    }
    return problems
  }

  static problems(spec, root = ReleasePackages.ROOT) {
    const pkg = ReleasePackages.manifest(spec, root)
    return [
      ...ReleasePackages.manifestProblems(spec, pkg),
      ...ReleasePackages.fileProblems(spec, pkg, ReleasePackages.packed(spec, root)),
    ]
  }
}
