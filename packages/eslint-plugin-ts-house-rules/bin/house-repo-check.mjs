#!/usr/bin/env node
import { HouseRepoCheckCli } from "../src/cli.mjs"

process.exitCode = await HouseRepoCheckCli.main(process.argv.slice(2))
