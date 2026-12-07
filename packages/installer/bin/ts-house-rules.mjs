#!/usr/bin/env node
import { InstallCli } from "../src/cli.mjs"

process.exitCode = await InstallCli.run(process.argv.slice(2))
