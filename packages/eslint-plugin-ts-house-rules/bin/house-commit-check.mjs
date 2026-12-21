#!/usr/bin/env node
import { HouseCommitCheckCli } from "../src/commit-cli.mjs"

process.exitCode = await HouseCommitCheckCli.main(process.argv.slice(2))
