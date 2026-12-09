#!/usr/bin/env node
import { DocsCli } from "./cli.mjs"

export class HouseDocs {
  static NAME = "house-docs"
  static USAGE =
    "usage: house-docs check [--all] [--update-baseline [--allow-grow]] [--root <dir>] " +
    "[--config <file>]\n" +
    "       house-docs build [--out <dir>] [--source-base <url>] [--root <dir>] [--config <file>]"

  static site() {
    return import("./site/site-cli.mjs")
  }

  static async run(argv, io = {}) {
    const { log = console.log, error = console.error, loadSite = HouseDocs.site } = io
    const [command, ...rest] = argv
    if (command === "check") return DocsCli.run(rest, io)
    if (command === "build") {
      try {
        const { SiteCli } = await loadSite()
        return await SiteCli.run(rest, io)
      } catch (failure) {
        error(failure instanceof Error ? failure.message : String(failure))
        return 1
      }
    }
    if (command === "--help" || command === "-h") {
      log(HouseDocs.USAGE)
      return 0
    }
    error(HouseDocs.USAGE)
    return 2
  }
}

if (DocsCli.isMain(import.meta.url, process.argv[1])) {
  process.exitCode = await HouseDocs.run(process.argv.slice(2))
}
