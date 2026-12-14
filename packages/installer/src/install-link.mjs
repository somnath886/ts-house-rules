import { lstatSync } from "node:fs"

export class InstallLink {
  static is(file) {
    try {
      return lstatSync(file).isSymbolicLink()
    } catch {
      return false
    }
  }

  static refuse(file, name, fix) {
    if (!InstallLink.is(file)) return
    throw new Error(
      `refused (symlink): ${name} is a symlink, so writing it would change what it points to; ${fix}`,
    )
  }
}
