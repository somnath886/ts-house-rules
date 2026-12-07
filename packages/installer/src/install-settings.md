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

Merges the hook entry. A hook whose command names `.claude/hooks/commit-hygiene.mjs` is the
installer's own: it is updated in place rather than added twice.

```ts
class InstallSettings {
  static FILE: "settings.json"
  static SCRIPT: ".claude/hooks/commit-hygiene.mjs"
  static COMMAND: string
  static TIMEOUT: 30
  static isObject(value: unknown): boolean
  static entry(): HookGroup
  static isOurs(hook: unknown): boolean
  static merge(text: string | null): { text: string; changed: boolean }
}
```

- `FILE`: the settings file inside `.claude/`.
- `SCRIPT`: the hook script's path from the project root.
- `COMMAND`: the hook command, `node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"`.
- `TIMEOUT`: the hook timeout in seconds.
- `isObject(value)`: whether `value` is a plain object (not `null`, not an array).
  - `value`: anything.
- `entry()`: the `PreToolUse` group the installer adds (the JSON above).
- `isOurs(hook)`: whether a hook's command names `SCRIPT`.
  - `hook`: one item of a group's `hooks` array.
- `merge(text)`: the settings with the hook added or updated, as two-space JSON ending in a
  newline, and whether that differs from `text`.
  - `text`: the current file, or `null` when there is none; a blank file reads as `{}`.
  - Throws when `text` is not JSON, not an object, `hooks` is not an object or
    `hooks.PreToolUse` is not an array. The installer then leaves the file alone and prints
    the entry to add by hand.

## Tests

`install-settings.test.mjs`: no file; other settings and hooks kept; a second merge unchanged;
an older command for the script updated; invalid JSON and wrong shapes; a blank file.
