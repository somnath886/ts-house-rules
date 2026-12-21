---
name: a11y-audit
description: Audit React UI for accessibility — keyboard reachability and order, focus visibility, focus trapping and return in dialogs and menus, labels and accessible names, roles and landmarks, headings, live regions, 390px-wide overflow, reduced motion, and contrast through theme tokens in light and dark. Reads the code, then checks in a real browser. Use when the user asks for an accessibility or a11y audit, keyboard or screen-reader support, focus fixes, contrast checks, or mobile overflow checks. Argument is a route, a component path or --diff. If the project has its own skill for the same task, use that one instead.
argument-hint: "[route | component-path | --diff]"
---

# Accessibility audit

Follow the project's `.agents/rules/` (core §3; shadcn layer §3 for
tokens). Report every finding; fix only if asked.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `a11y-audit [route | component-path | --diff]`

## 1. Read the code

For each component in scope:

- **Native first**: clickable things are `<button type="button">` or
  `<a href>`, not `div onClick`. A custom widget has the matching role and
  keyboard handling (Enter/Space, arrows for lists, menus, tabs).
- **Names**: every input has a `<label htmlFor>` or `aria-label`; icon-only
  buttons have `aria-label`; images have `alt` (empty for decoration);
  links say where they go (no bare "click here").
- **Structure**: one `h1` per page, headings in order, landmarks (`header`,
  `nav`, `main`, `footer`), lists as `ul`/`ol`, tables with `th` and
  `scope`.
- **Focus**: no `outline-none` without a `focus-visible:` replacement; no
  positive `tabIndex`; dialogs, sheets and menus trap focus, close on
  Escape and return focus to their trigger (Radix and Base UI primitives do
  this; custom ones often do not).
- **State**: `aria-expanded`, `aria-selected`, `aria-pressed`,
  `aria-invalid` with `aria-describedby` pointing at the error text; async
  results and toasts in an `aria-live` region.
- **Motion**: animations respect `motion-reduce:`.
- **Colour**: text uses token pairs meant to contrast (`text-foreground` on
  `bg-background`, `text-muted-foreground` only for secondary text);
  meaning never by colour alone.
- **Overflow**: data text wraps (`break-all-text`); fixed widths and
  `whitespace-nowrap` on content that can grow.

ESLint's `jsx-a11y` rules catch part of this where the project's config
has them (the house presets do not add them); run the project's lint
first and do not repeat its findings by hand.

## 2. Check in a browser

Use `verify-in-browser` (playwright-core, cached Chromium) on each route in
scope:

1. **Keyboard**: from the top, press Tab through the page and record the
   focused element each time (`document.activeElement` tag, name, role).
   Every interactive element is reached, in visual order, with a visible
   focus ring (screenshot a few). Open each dialog or menu with the
   keyboard, Tab inside it (focus stays in), Escape (it closes), and check
   focus returned to the trigger.
2. **Accessibility tree**: `page.accessibility.snapshot()` or
   `locator.ariaSnapshot()`; look for unnamed buttons, links and inputs.
3. **Width 390px**: `document.documentElement.scrollWidth <= 390`; list any
   element wider than the viewport.
4. **Contrast**: in light and dark, compute the contrast of text against
   its background for body, muted and button text (4.5:1, 3:1 for large
   text and UI borders). If axe-core is available in the project, run it
   too; do not install it without asking.
5. **Zoom**: 200% text zoom (or a 640px viewport at 2x) keeps content
   usable.

## Report

| #   | Where (file:line or route) | Check | Problem | Severity |
| --- | -------------------------- | ----- | ------- | -------- |

Severity: blocker (cannot use with keyboard or screen reader), serious,
minor. End with the counts and which checks were done in the browser.
