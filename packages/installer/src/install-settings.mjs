export class InstallSettings {
  static FILE = "settings.json"

  static SCRIPT = ".claude/hooks/commit-hygiene.mjs"

  static COMMAND = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"'

  static TIMEOUT = 30

  static isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
  }

  static entry() {
    return {
      matcher: "Bash",
      hooks: [
        { type: "command", command: InstallSettings.COMMAND, timeout: InstallSettings.TIMEOUT },
      ],
    }
  }

  static isOurs(hook) {
    return (
      InstallSettings.isObject(hook) &&
      typeof hook.command === "string" &&
      hook.command.includes(InstallSettings.SCRIPT)
    )
  }

  static merge(text) {
    let settings = {}
    if (text !== null && text.trim().length > 0) {
      try {
        settings = JSON.parse(text)
      } catch {
        throw new Error(`.claude/${InstallSettings.FILE} is not valid JSON`)
      }
    }
    if (!InstallSettings.isObject(settings)) {
      throw new Error(`.claude/${InstallSettings.FILE} is not a JSON object`)
    }
    if (settings.hooks === undefined) settings.hooks = {}
    if (!InstallSettings.isObject(settings.hooks)) {
      throw new Error(`.claude/${InstallSettings.FILE} "hooks" is not an object`)
    }
    if (settings.hooks.PreToolUse === undefined) settings.hooks.PreToolUse = []
    const pre = settings.hooks.PreToolUse
    if (!Array.isArray(pre)) {
      throw new Error(`.claude/${InstallSettings.FILE} "hooks.PreToolUse" is not an array`)
    }
    const hooks = pre.flatMap((group) =>
      InstallSettings.isObject(group) && Array.isArray(group.hooks) ? group.hooks : [],
    )
    const ours = hooks.find((hook) => InstallSettings.isOurs(hook))
    if (ours === undefined) {
      pre.push(InstallSettings.entry())
    } else {
      ours.type = "command"
      ours.command = InstallSettings.COMMAND
      ours.timeout = InstallSettings.TIMEOUT
    }
    const merged = `${JSON.stringify(settings, null, 2)}\n`
    return { text: merged, changed: merged !== text }
  }
}
