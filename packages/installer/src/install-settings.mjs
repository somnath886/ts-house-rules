export class InstallSettings {
  static FILE = "settings.json"

  static LOCAL_FILE = "settings.local.json"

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

  static serialize(settings, text) {
    const merged = `${JSON.stringify(settings, null, 2)}\n`
    return { text: merged, changed: merged !== text }
  }

  static merge(text) {
    const settings = InstallSettings.parse(text)
    const ours = InstallSettings.ours(settings)
    if (ours === undefined) {
      settings.hooks.PreToolUse.push(InstallSettings.entry())
    } else {
      ours.type = "command"
      ours.command = InstallSettings.COMMAND
      if (typeof ours.timeout !== "number" || ours.timeout <= 0) {
        ours.timeout = InstallSettings.TIMEOUT
      }
    }
    return InstallSettings.serialize(settings, text)
  }

  static remove(text) {
    const settings = InstallSettings.parse(text)
    if (InstallSettings.ours(settings) === undefined) return { text, changed: false }
    const pre = settings.hooks.PreToolUse
    for (const group of InstallSettings.groups(settings)) {
      group.hooks = group.hooks.filter((hook) => !InstallSettings.isOurs(hook))
    }
    settings.hooks.PreToolUse = pre.filter(
      (group) =>
        !InstallSettings.isObject(group) || !Array.isArray(group.hooks) || group.hooks.length > 0,
    )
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

  static decide({ flag, previous, registered, local }) {
    if (flag === "off") return { want: "remove", record: false, note: null }
    if (local && !registered) {
      return {
        want: "none",
        record: true,
        note: `registered in .claude/${InstallSettings.LOCAL_FILE}`,
      }
    }
    if (flag === "on") return { want: "add", record: true, note: null }
    if (registered) return { want: "add", record: true, note: null }
    const installedBefore =
      previous.hook === true || (previous.hook === null && previous.version !== null)
    if (previous.hook === false || installedBefore) {
      return {
        want: "none",
        record: false,
        note: "not in settings.json (removed or turned off); run with --hook to add it back",
      }
    }
    return { want: "add", record: true, note: null }
  }
}
