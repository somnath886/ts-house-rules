# install-settings.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only, no I/O). Adds the commit-hygiene hook to a
project's `.claude/settings.json` and keeps every other setting as it was.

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

Adds, updates or removes the hook entry, and decides which to do. A hook whose command names
`.claude/hooks/commit-hygiene.mjs` is the installer's own: it is updated in place rather than
added twice, and its `timeout` is kept when the project changed it.

The hook is opt-out. The manifest records whether it is on (`hook`), and `decide` respects a
project that turned it off with `--no-hook` or removed it from `settings.json` by hand: later
installs leave it out until `--hook`.

```ts
class InstallSettings {
  static FILE: "settings.json"
  static LOCAL_FILE: "settings.local.json"
  static SCRIPT: ".claude/hooks/commit-hygiene.mjs"
  static COMMAND: string
  static TIMEOUT: 30
  static isObject(value: unknown): boolean
  static entry(): HookGroup
  static isOurs(hook: unknown): boolean
  static parse(text: string | null): Settings
  static groups(settings: Settings): HookGroup[]
  static ours(settings: Settings): Hook | undefined
  static serialize(settings: Settings, text: string | null): { text: string; changed: boolean }
  static merge(text: string | null): { text: string; changed: boolean }
  static remove(text: string | null): { text: string | null; changed: boolean }
  static isEmpty(text: string | null): boolean
  static registered(text: string | null): boolean
  static decide({
    flag,
    previous,
    registered,
    local,
  }: {
    flag: "on" | "off" | null
    previous: { version: string | null; hook: boolean | null }
    registered: boolean
    local: boolean
  }): { want: "add" | "remove" | "none"; record: boolean; note: string | null }
}
```

- `FILE`: the settings file inside `.claude/`.
- `LOCAL_FILE`: the personal settings file inside `.claude/`, read but never written.
- `SCRIPT`: the hook script's path from the project root.
- `COMMAND`: the hook command, `node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"`.
- `TIMEOUT`: the hook timeout in seconds.
- `isObject(value)`: whether `value` is a plain object (not `null`, not an array).
  - `value`: anything.
- `entry()`: the `PreToolUse` group the installer adds (the JSON above).
- `isOurs(hook)`: whether a hook's command names `SCRIPT`.
  - `hook`: one item of a group's `hooks` array.
- `parse(text)`: the settings object with `hooks.PreToolUse` present.
  - `text`: the current file, or `null` when there is none; a blank file reads as `{}`.
  - Throws when `text` is not JSON, not an object, `hooks` is not an object or
    `hooks.PreToolUse` is not an array. The installer then leaves the file alone and prints
    the entry to add by hand.
- `groups(settings)`: the `PreToolUse` groups that have a `hooks` array.
  - `settings`: from `parse`.
- `ours(settings)`: the installer's own hook, or `undefined`.
  - `settings`: from `parse`.
- `serialize(settings, text)`: two-space JSON ending in a newline, and whether it differs from
  `text`.
  - `settings`: the changed object.
  - `text`: the file as read.
- `merge(text)`: the settings with the hook added, or updated in place (command and type; the
  timeout only when it is not a positive number).
  - `text`: as for `parse`.
  - Throws as `parse` does.
- `remove(text)`: the settings without the installer's hook, dropping a group, `PreToolUse` or
  `hooks` only when that leaves it empty; unchanged when the hook is not there.
  - `text`: as for `parse`.
  - Throws as `parse` does.
- `isEmpty(text)`: whether the text is an empty JSON object or blank, the state `remove` leaves
  when the hook was the only setting; `false` for `null` and for text that does not parse. An
  uninstall deletes such a file when the installer created it.
  - `text`: a settings file, or `null`.
- `registered(text)`: whether the text registers the installer's hook; `false` for a missing or
  unreadable file.
  - `text`: a settings file, or `null`.
- `decide({ flag, previous, registered, local })`: what to do and what to record in the
  manifest:
  - `--no-hook` (`flag: "off"`): remove, record `false`.
  - registered in `settings.local.json` but not in `settings.json`: leave it, record `true`.
  - `--hook`, or already registered: add or update, record `true`.
  - turned off before (`hook: false`), or installed before (`hook: true`, or an older manifest
    with a version) and now missing: leave it out, record `false`, with a note naming `--hook`.
  - otherwise (a first install): add, record `true`.
  - `flag`: `"on"` for `--hook`, `"off"` for `--no-hook`, else `null`.
  - `previous`: the previous manifest's `version` and `hook`.
  - `registered`: whether `settings.json` registers the hook.
  - `local`: whether `settings.local.json` registers it.

## Tests

`install-settings.test.mjs`: no file; other settings and hooks kept; a second merge unchanged;
an older command for the script updated; invalid JSON and wrong shapes; a blank file; a changed
timeout kept; removal of only the installer's hook and the containers it empties; `registered`;
`isEmpty`; every `decide` case.
