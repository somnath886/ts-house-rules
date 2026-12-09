#!/usr/bin/env node
import { InstallNode } from "../src/install-node.mjs"

const problem = InstallNode.problem(process.versions.node)
if (problem !== null) {
  console.error(problem)
  process.exitCode = 1
} else {
  import("../src/cli.mjs")
    .then(({ InstallCli }) => InstallCli.run(process.argv.slice(2)))
    .then((code) => {
      process.exitCode = code
    })
}
