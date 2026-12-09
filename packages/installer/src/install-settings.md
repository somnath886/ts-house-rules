# install-settings.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only, no I/O). Takes the shelved commit-hygiene
hook out of a project's `.claude/settings.json` and keeps every other setting as it was.

Up to 0.6.0 the installer added this entry; an install that upgrades an older one, or an
uninstall of one, now removes it:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs\"",
            "timeout": 30
          }
        ]
      }
    ]
  }
}
```

## `InstallSettings`

Finds and removes the hook entry. Only a `PreToolUse` hook of type `command` whose command is
exactly `COMMAND` is the installer's own: every install from 0.3.0 to 0.6.0 wrote that command
(and rewrote an older one for the same script to it). A command that only mentions the script
(`COMMAND && node scripts/other.mjs`, a comment naming it) or a hook under another event is the
project's and is kept; `mentions` lets the caller report it. Nothing here adds the hook any more.

```ts
class InstallSettings {
  static FILE: "settings.json"
  static LOCAL_FILE: "settings.local.json"
  static SCRIPT: ".claude/hooks/commit-hygiene.mjs"
  static HOOK_FILE: "hooks/commit-hygiene.mjs"
  static COMMAND: string
  static SHELVED: string
  static SHELVED_LEFT: string
  static isObject(value: unknown): boolean
  static isOurs(hook: unknown): boolean
  static mentions(text: string | null): boolean
  static parse(text: string | null): Settings
  static groups(settings: Settings): HookGroup[]
  static ours(settings: Settings): Hook | undefined
  static indent(text: string | null): number | string
  static serialize(settings: Settings, text: string | null): { text: string; changed: boolean }
  static remove(text: string | null): { text: string | null; changed: boolean }
  static isEmpty(text: string | null): boolean
  static registered(text: string | null): boolean
}
```

- `FILE`: the settings file inside `.claude/`.
- `LOCAL_FILE`: the personal settings file inside `.claude/`, read but never written.
- `SCRIPT`: the hook script's path from the project root.
- `HOOK_FILE`: the same path relative to `.claude/`, as the manifest and the plan name it.
- `COMMAND`: the command the installer registered,
  `node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"`.
- `SHELVED`: the one line an install prints when it removes the hook script or its entry: that
  the hook was removed, and why (shelved in 0.6.1 after reviews found ways around it and an
  unsafe code path in it).
- `SHELVED_LEFT`: the line printed instead when nothing was removed but something listed above
  still names the hook (a changed script, a `settings.local.json`, a command that only mentions
  it, a symlinked or unparsable `settings.json`).
- `isObject(value)`: whether `value` is a plain object (not `null`, not an array).
  - `value`: anything.
- `isOurs(hook)`: whether a hook is `{ type: "command" }` with a command equal to `COMMAND`
  (surrounding blanks ignored).
  - `hook`: one item of a group's `hooks` array.
- `mentions(text)`: whether the text names `SCRIPT` anywhere; `false` for `null`.
  - `text`: a settings file, or `null`.
- `parse(text)`: the settings object with `hooks.PreToolUse` present.
  - `text`: the current file, or `null` when there is none; a blank file reads as `{}`.
  - Throws when `text` is not JSON, not an object, `hooks` is not an object or
    `hooks.PreToolUse` is not an array. The installer then leaves the file alone, and reports it
    only when it `mentions` the script.
- `groups(settings)`: the `PreToolUse` groups that have a `hooks` array.
  - `settings`: from `parse`.
- `ours(settings)`: the installer's own hook, or `undefined`.
  - `settings`: from `parse`.
- `indent(text)`: the indent of the file's first nested line (a number of spaces or a tab
  string); `2` when there is none.
  - `text`: the file as read.
- `serialize(settings, text)`: JSON with `text`'s indent and line ending (`\r\n` when the file
  uses it), ending in one, and whether it differs from `text`. Key order is kept.
  - `settings`: the changed object.
  - `text`: the file as read.
- `remove(text)`: the settings without the installer's hooks. A group, `PreToolUse` or `hooks`
  is dropped only when this removal empties it; a group that was empty before stays. Unchanged
  (the same text) when no hook is the installer's.
  - `text`: as for `parse`.
  - Throws as `parse` does.
- `isEmpty(text)`: whether the text is an empty JSON object or blank, the state `remove` leaves
  when the hook was the only setting; `false` for `null` and for text that does not parse. An
  install or uninstall deletes such a file when the installer created it.
  - `text`: a settings file, or `null`.
- `registered(text)`: whether the text holds the installer's own hook; `false` for a missing or
  unreadable file.
  - `text`: a settings file, or `null`.

## Tests

`install-settings.test.mjs`: invalid JSON and wrong shapes; a missing or blank file; removal of
the entry 0.6.0 wrote and only that, with every other hook and setting kept; a command that only
mentions the script, a non-command hook and an already empty group kept; tab, four-space and
CRLF files keeping their format; nothing changed when the hook is not there; `registered`;
`isEmpty`; the shelved line and the hook path; no method left that adds the hook.
