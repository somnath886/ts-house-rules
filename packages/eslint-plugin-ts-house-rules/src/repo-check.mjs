import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { HouseCommentCheck } from "./no-comments.mjs"
import { HouseExports } from "./exports.mjs"
import { HouseFileCheck } from "./file-naming.mjs"
import { HouseIndexCheck } from "./index-reexports-only.mjs"
import { HouseLibLayout } from "./lib-layout.mjs"
import { HouseNaming } from "./naming.mjs"
import { HouseScope } from "./scope.mjs"
import { HouseSuppressions } from "./suppressions.mjs"

export class HouseRepoCheck {
  static QUALIFIER = /\.[a-z0-9]+(?:-[a-z0-9]+)*$/

  static WALK_SKIP = new Set([".git", "node_modules"])

  static isGit(root) {
    try {
      const output = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      })
      return output.trim() === "true"
    } catch {
      return false
    }
  }

  static gitFiles(root) {
    const output = execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
    )
    return output.split("\0").filter((rel) => rel && fs.existsSync(path.join(root, rel)))
  }

  static walk(root, settings, dir = "") {
    const found = []
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (HouseRepoCheck.WALK_SKIP.has(entry.name)) continue
        if (settings.skipDirs.includes(entry.name)) continue
        found.push(...HouseRepoCheck.walk(root, settings, rel))
      } else if (entry.isFile()) {
        found.push(rel)
      }
    }
    return found
  }

  static files(root, settings) {
    const list = HouseRepoCheck.isGit(root)
      ? HouseRepoCheck.gitFiles(root)
      : HouseRepoCheck.walk(root, settings)
    return list.sort()
  }

  static badDirPaths(rel, settings) {
    const segments = path.posix.dirname(rel).split("/")
    return segments
      .map((segment, index) => ({ segment, at: segments.slice(0, index + 1).join("/") }))
      .filter(({ segment }) => segment !== "." && !HouseNaming.dirOk(segment, settings.naming))
      .map(({ at }) => at)
  }

  static qualifierPattern(settings) {
    const words = settings.naming.qualifiers.filter((word) => word !== "test" && word !== "d")
    if (words.length === 0) return null
    return new RegExp(`\\.(?:${words.map((word) => word.replace(/[^a-z0-9-]/gi, "")).join("|")})$`)
  }

  static sourceNamed(dir, name) {
    return HouseScope.SOURCE_EXTENSIONS.some((ext) =>
      fs.existsSync(path.join(dir, `${name}${ext}`)),
    )
  }

  static hasSource(dir, base, settings) {
    const pattern = HouseRepoCheck.qualifierPattern(settings)
    const names = pattern ? [base, base.replace(pattern, "")] : [base]
    return names.some((name) => HouseRepoCheck.sourceNamed(dir, name))
  }

  static listedNames(base, settings) {
    const pattern = HouseRepoCheck.qualifierPattern(settings)
    const names = [base]
    while (pattern && pattern.test(names.at(-1))) names.push(names.at(-1).replace(pattern, ""))
    return names
  }

  static testHasSource(dir, base, settings) {
    if (settings.orphanTests === "exact") return HouseRepoCheck.sourceNamed(dir, base)
    if (settings.orphanTests === "listed") {
      return HouseRepoCheck.listedNames(base, settings).some((name) =>
        HouseRepoCheck.sourceNamed(dir, name),
      )
    }
    const pattern = HouseRepoCheck.qualifierPattern(settings)
    const plain = pattern ? base.replace(pattern, "") : base
    const names = [base, plain.replace(HouseRepoCheck.QUALIFIER, "")]
    return names.some((name) => HouseRepoCheck.hasSource(dir, name, settings))
  }

  static comments(text, program) {
    const found = (program.comments ?? []).map((comment) => ({
      line: comment.loc.start.line,
      body: HouseCommentCheck.body(comment),
    }))
    if (text.startsWith("#!") && !found.some((comment) => comment.body.startsWith("#!"))) {
      found.unshift({ line: 1, body: text.split(/\r?\n/, 1)[0] })
    }
    return found
  }

  static naming(rel, program, settings) {
    const found = HouseFileCheck.problems(rel, program, settings)
      .filter((problem) => problem.messageId !== "dir")
      .map((problem) => `${problem.messageId} ${rel}`)
    if (program && !HouseIndexCheck.ok(rel, program)) found.push(`index ${rel}`)
    return found
  }

  static layout(rel, settings) {
    if (!settings.libLayout) return []
    return HouseLibLayout.placement(rel, settings.libLayout) ? [`lib-layout ${rel}`] : []
  }

  static structure(root, rel, text, program, settings) {
    const file = path.join(root, rel)
    const found = []
    const siblings = HouseScope.siblings(file, settings)
    if (HouseScope.isTested(file, root, settings)) {
      const dir = path.dirname(file)
      const base = HouseScope.baseName(file)
      if (HouseScope.isTest(file) && !HouseRepoCheck.testHasSource(dir, base, settings)) {
        found.push(`orphan-test ${rel}`)
      }
      if (
        HouseScope.isSource(file) &&
        !siblings.tests.some((test) => fs.existsSync(test)) &&
        !HouseExports.typeOnly(program)
      ) {
        found.push(`missing-test ${rel}`)
      }
    }
    const everyComment = HouseScope.inCommentRoots(rel, settings)
    if (!everyComment && !HouseScope.inRoots(rel, settings)) return found
    const check = everyComment ? HouseCommentCheck.problem : HouseCommentCheck.lockProblem
    const markdown = HouseSuppressions.readDoc(siblings.doc)
    const prefix = settings.suppressionPrefix
    for (const comment of HouseRepoCheck.comments(text, program)) {
      if (check(comment.body, markdown, prefix, settings.suppressible) === null) continue
      found.push(`comment ${rel}:${comment.line}`)
    }
    return found
  }

  static violations(root, files, parse, settings) {
    const dirs = new Set()
    const found = []
    for (const rel of files) {
      const named = HouseScope.inRoots(rel, settings)
      if (!named && !HouseScope.inCommentRoots(rel, settings)) continue
      if (named) {
        for (const dir of HouseRepoCheck.badDirPaths(rel, settings)) dirs.add(dir)
        found.push(...HouseRepoCheck.layout(rel, settings))
      }
      if (!HouseNaming.isCode(rel)) {
        if (named && rel.endsWith(".md")) found.push(...HouseRepoCheck.naming(rel, null, settings))
        continue
      }
      const file = path.join(root, rel)
      const text = fs.readFileSync(file, "utf8")
      let program
      try {
        program = parse(text, file)
      } catch {
        found.push(`parse ${rel}`)
        continue
      }
      if (named) found.push(...HouseRepoCheck.naming(rel, program, settings))
      if (HouseScope.isCode(file)) {
        found.push(...HouseRepoCheck.structure(root, rel, text, program, settings))
      }
    }
    return [...[...dirs].map((dir) => `dir ${dir}`), ...found].sort()
  }
}
