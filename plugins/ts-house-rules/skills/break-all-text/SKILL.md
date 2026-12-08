---
name: break-all-text
description: Audit and fix text elements that render dynamic data without wrapping, so unbroken machine strings (hashes, base64, long URLs, ids, encoded payloads) wrap instead of overflowing, and are not clipped out of print or PDF exports. Checks break-all, the inert-without-min-w-0 flex case, pre without whitespace-pre-wrap, redundant break-words pairs and clipping containers in export views. Use when the user asks to check or enforce break-all, fix text overflow or content running off the page, or audit wrapping. If the project has its own skill for the same task, use that one instead.
argument-hint: "[path | --diff | --export]"
---

# Wrap dynamic text

Every element that renders **dynamic text** wraps it. Data can hold a
700-character token, a hash, a base64 blob or a URL with no spaces; text that
cannot break mid-token overflows its container. Machine strings get
`break-all`; prose gets `wrap-anywhere` (breaks only when a word cannot fit).

## Why it matters

In the app an overflow is ugly. In a **print or export view** (markup
rendered to a static document: PDF, print stylesheet, `renderToStaticMarkup`
for a report) it is **data loss**: overflowing content is clipped and never
appears in the document, and nobody notices. Audit those views first. Find
them by name (`print`, `export`, `report`, `pdf`) or by
`renderToStaticMarkup` callers.

## The rule

**Wraps:** any element whose content is not a literal: it renders
`{value}`, an interpolation or `children`. `p`, `span`, `div`, `li`, `dd`,
`dt`, `td`, `th`, headings, `a` whose label is a URL or id, `pre`, `code`,
tooltip and popover bodies that echo data.

**Exempt:** static copy (labels, headings, button text, empty states);
icon-only elements; elements using `truncate` or `line-clamp-*` on purpose
(single-line chrome); numbers and counts.

## Three gotchas

1. **`break-all` is inert in a flex item without `min-w-0`.** A flex child
   does not shrink below its content width, so the text never gets a box
   narrow enough to break in: `<dd className="min-w-0 break-all">`. Same for
   grid items.
2. **`<pre>` needs `whitespace-pre-wrap`** too; `white-space: pre` stops all
   wrapping.
3. **`break-all break-words` is redundant**: drop `break-words`.

In export views also flag **clipping containers**: `overflow-auto`,
`overflow-y-auto`, `max-h-*`, `line-clamp-*`, closed `<details>`. They hide
content the same way. `overflow-x-auto` on a block that already wraps is
harmless.

## Audit

Pick a scope first; a whole-repo sweep is mostly static copy. `--diff` (the
branch's changed files), a path, or `--export` (the print/export views).

```bash
grep -rn 'className="[^"]*text-\(xs\|sm\|base\|lg\|xl\)[^"]*"' --include="*.tsx" <SCOPE> \
  | grep -v 'break-all\|wrap-anywhere\|truncate\|line-clamp' | grep '{'
```

```bash
git diff --name-only main...HEAD -- '*.tsx' | xargs grep -n 'className=' \
  | grep -v 'break-all\|wrap-anywhere\|truncate\|line-clamp' | grep '{'
```

```bash
grep -rn 'break-words break-all\|break-all break-words' --include="*.tsx" <SCOPE>
grep -rn 'break-all' --include="*.tsx" <SCOPE> | grep -v 'min-w-0'
grep -rn 'overflow-auto\|overflow-y-auto\|max-h-\|<details' --include="*.tsx" <EXPORT_SCOPE>
```

The greps miss multi-line JSX (className on one line, `{value}` lines
below), which is most formatted JSX. Use them to find **files**, then read
every text element in each file. Never report grep output as findings. For
the `min-w-0` grep, keep only hits whose parent is a flex or grid row.

## Fix

- Add `break-all` (or `wrap-anywhere` for prose); add `min-w-0` on a flex or
  grid item; add `whitespace-pre-wrap` on `pre`; drop a redundant
  `break-words`.
- A component shared by the app and an export gets a print variant
  (`variant="interactive" | "print"`: the print one is always expanded,
  never scrolls, always wraps) rather than one compromise.
- Run Prettier (it reorders Tailwind classes) before re-reading a file you
  will patch again, then the typecheck and ESLint on the touched files. Check
  a 390px-wide viewport with `verify-in-browser` when the change is visible.

## Report

| #   | File:line | Element | Issue | Tier |
| --- | --------- | ------- | ----- | ---- |

Tier is "Export (data loss)" or "App (cosmetic)". End with the totals, how
many are in export views, and the redundant pairs found. If asked to fix,
apply the fixes and report what was verified.
