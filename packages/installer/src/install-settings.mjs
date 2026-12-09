export class InstallSettings {
  static FILE = "settings.json"

  static LOCAL_FILE = "settings.local.json"

  static SCRIPT = ".claude/hooks/commit-hygiene.mjs"

  static HOOK_FILE = "hooks/commit-hygiene.mjs"

  static COMMAND = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"'

  static SHELVED =
    "commit-hygiene hook removed: it is shelved since 0.6.1, after reviews found ways around it " +
    "and an unsafe code path in it, so ts-house-rules no longer installs it"

  static SHELVED_LEFT =
    "the commit-hygiene hook is shelved since 0.6.1 and ts-house-rules no longer installs it; " +
    "what is listed above still names it, so remove that by hand"

  static isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
  }

  static isOurs(hook) {
    return (
      InstallSettings.isObject(hook) &&
      hook.type === "command" &&
      typeof hook.command === "string" &&
      hook.command.trim() === InstallSettings.COMMAND
    )
  }

  static mentions(text) {
    return typeof text === "string" && text.includes(InstallSettings.SCRIPT)
  }

  static parse(text) {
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
    return settings
  }

  static groups(settings) {
    return settings.hooks.PreToolUse.filter(
      (group) => InstallSettings.isObject(group) && Array.isArray(group.hooks),
    )
  }

  static ours(settings) {
    return InstallSettings.groups(settings)
      .flatMap((group) => group.hooks)
      .find((hook) => InstallSettings.isOurs(hook))
  }

  static indent(text) {
    const match = typeof text === "string" ? /^[{[][^\n]*\r?\n([ \t]+)\S/.exec(text) : null
    return match === null ? 2 : match[1]
  }

  static serialize(settings, text) {
    const eol = typeof text === "string" && text.includes("\r\n") ? "\r\n" : "\n"
    const json = JSON.stringify(settings, null, InstallSettings.indent(text))
    const merged = `${json.split("\n").join(eol)}${eol}`
    return { text: merged, changed: merged !== text }
  }

  static remove(text) {
    const settings = InstallSettings.parse(text)
    if (InstallSettings.ours(settings) === undefined) return { text, changed: false }
    const pre = settings.hooks.PreToolUse
    const emptied = new Set()
    for (const group of InstallSettings.groups(settings)) {
      const before = group.hooks.length
      group.hooks = group.hooks.filter((hook) => !InstallSettings.isOurs(hook))
      if (before > 0 && group.hooks.length === 0) emptied.add(group)
    }
    settings.hooks.PreToolUse = pre.filter((group) => !emptied.has(group))
    if (settings.hooks.PreToolUse.length === 0) delete settings.hooks.PreToolUse
    if (Object.keys(settings.hooks).length === 0) delete settings.hooks
    return InstallSettings.serialize(settings, text)
  }

  static isEmpty(text) {
    if (text === null) return false
    try {
      const settings = text.trim().length === 0 ? {} : JSON.parse(text)
      return InstallSettings.isObject(settings) && Object.keys(settings).length === 0
    } catch {
      return false
    }
  }

  static registered(text) {
    if (text === null) return false
    try {
      return InstallSettings.ours(InstallSettings.parse(text)) !== undefined
    } catch {
      return false
    }
  }
}
