---
name: verify-in-browser
description: Verify a UI change in a real headless browser — start or reuse the dev server, drive the page with playwright-core and a cached Chromium, collect console errors, page errors and failed requests (the dev overlay issues curl never sees), and take screenshots at 390, 1024, 1280 and 1440px in light and dark. Use when the user asks to verify, check, test or screenshot a change in the browser, or before reporting a visible change as done. Argument is a route or URL path. If the project has its own skill for this (for example a verify skill that knows its sign-in), use that one instead.
argument-hint: "[route] [--port <n>]"
---

# Verify in a browser

Typecheck and lint say nothing about what renders. Before calling a visible
change done, load it in a real browser and look.

**Usage:** `verify-in-browser [route] [--port <n>]`

## 1. Browser

- Prefer a project dependency: `playwright-core` or `playwright` in
  `node_modules`.
- Else find a cached Chromium: `~/Library/Caches/ms-playwright/` (macOS),
  `~/.cache/ms-playwright/` (Linux), `%LOCALAPPDATA%\ms-playwright\`
  (Windows). Use the newest `chromium_headless_shell-*` (or `chromium-*`)
  directory's executable as `executablePath`.
- And a `playwright-core` package: the project's, or an existing copy
  (`find ~/.npm/_npx -maxdepth 3 -name playwright-core`; it is CommonJS, so
  load it with `createRequire(import.meta.url)`). Only if neither exists,
  ask before installing `playwright-core` into the session's scratch
  directory (never into the project).
- No browser at all: say so and stop; do not report the change verified.

## 2. Dev server

- Read the dev script and port from `package.json` (Next defaults to 3000,
  Vite to 5173). If something already listens there, ask whether it is
  this project's server and reuse it; never kill a process you did not
  start.
- Otherwise start it on a free port in the background
  (`next dev -p <port>`, `vite --port <port> --strictPort`), wait until the
  URL answers, and stop it when done.
- Pages behind auth: ask the user to sign in in a normal browser and use a
  dev fixture route or a storage state they provide. Never type or store a
  real password.

## 3. Script

Write the script in the scratch directory, not the project:

```js
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PW_CORE)

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const problems = []
for (const scheme of ["light", "dark"]) {
  for (const width of [390, 1024, 1280, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme })
    page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`))
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`))
    page.on("requestfailed", (r) => problems.push(`failed: ${r.url()}`))
    page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()}: ${r.url()}`))
    await page.goto(process.env.URL, { waitUntil: "networkidle" })
    await page.getByRole("heading", { level: 1 }).first().waitFor()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) problems.push(`${scheme} ${width}px: ${overflow}px horizontal overflow`)
    await page.screenshot({ path: `shot-${scheme}-${width}.png`, fullPage: true, timeout: 20000 })
    await page.close()
  }
}
await browser.close()
console.log(problems.length ? problems.join("\n") : "no problems")
```

- If the app themes by a class (`.dark` on `html`) rather than
  `prefers-color-scheme`, set it with `page.addInitScript` or the app's
  stored preference instead of `colorScheme`.
- Wait for UI state (a heading, a row count, an enabled button), not fixed
  sleeps; the first compile of a dev route can take 30 seconds.
- **Validate the harness**: assert that each locator matched (count > 0)
  and each click changed something. A selector that matches nothing makes a
  passing feature look broken, or a broken one look fine.

## 4. Look

Open the screenshots (Read them) and check what the change was meant to
do, plus: no overflow at 390px, no clipped text, readable contrast in both
schemes, nothing overlapping. For a before/after claim, run the same script
on the base branch's build or a stash and compare; numbers or images, not
impressions.

## Report

The URL, viewports and schemes checked, console and page errors (or
none), failed requests, overflow, screenshot paths, and what was confirmed
by eye. Anything that could not be checked is named as unchecked.
