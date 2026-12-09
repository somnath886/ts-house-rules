export class InstallNode {
  static MIN = 18

  static problem(version) {
    const major = Number(String(version).split(".")[0])
    if (Number.isInteger(major) && major >= InstallNode.MIN) return null
    return (
      `ts-house-rules needs Node ${InstallNode.MIN} or later; this is Node ${version}. ` +
      "Nothing was read or written. Switch to a newer Node and run it again."
    )
  }
}
