import { InstallManifest } from "./install-manifest.mjs"

export class InstallPrompt {
  static CHOICES =
    "[o]verwrite (yours is backed up)  [s]kip  [d]iff  [O]verwrite all  [S]kip all  [q]uit (nothing written)"

  static REASON = {
    true: "changed here since the last install",
    false: "already here, not written by an earlier install",
  }

  static async resolve(conflicts, { mode, ask, diff, log, manifest }) {
    const choices = new Map()
    let all = mode
    for (const entry of conflicts) {
      if (all !== null) {
        choices.set(entry.path, all)
        continue
      }
      const reason =
        InstallPrompt.REASON[entry.path in manifest.files || entry.path in manifest.kept]
      log(`\nConflict: ${entry.display ?? `${InstallManifest.DIR}/${entry.path}`} (${reason})`)
      for (;;) {
        const answer = ((await ask(`  ${InstallPrompt.CHOICES} > `)) ?? "q").trim()
        if (answer === "o") choices.set(entry.path, "overwrite")
        else if (answer === "s") choices.set(entry.path, "skip")
        else if (answer === "O") all = "overwrite"
        else if (answer === "S") all = "skip"
        else if (answer === "q") return null
        else if (answer === "d") {
          diff(entry)
          continue
        } else continue
        if (all !== null) choices.set(entry.path, all)
        break
      }
    }
    return choices
  }

  static async stacks(detected, { ask, parse }) {
    for (;;) {
      const shown = detected.length > 0 ? detected.join(", ") : "none"
      const answer = (
        (await ask(`Stacks detected: ${shown}. Enter to accept, or type a list > `)) ?? ""
      ).trim()
      if (answer.length === 0) return detected
      try {
        return parse(answer)
      } catch (error) {
        void error
      }
    }
  }
}
