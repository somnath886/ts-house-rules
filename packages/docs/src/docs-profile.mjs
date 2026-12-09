export class DocsProfile {
  static HOUSE = "house"
  static HEADINGS = "headings"
  static NAMES = [DocsProfile.HOUSE, DocsProfile.HEADINGS]
  static PROFILES = new Map([
    [
      DocsProfile.HOUSE,
      {
        constantsBlock: true,
        formatRules: true,
        treeRules: ["nodoc", "orphan", "dup"],
        shadowedNeedDoc: false,
      },
    ],
    [
      DocsProfile.HEADINGS,
      { constantsBlock: false, formatRules: false, treeRules: ["nodoc"], shadowedNeedDoc: true },
    ],
  ])

  static normalize(given, where = "house config") {
    if (given === undefined || given === null) return DocsProfile.HOUSE
    if (!DocsProfile.NAMES.includes(given)) {
      throw new Error(`${where}: \`docs.format\` is one of ${DocsProfile.NAMES.join(", ")}`)
    }
    return given
  }

  static of(format) {
    return DocsProfile.PROFILES.get(format) ?? DocsProfile.PROFILES.get(DocsProfile.HOUSE)
  }

  static constantsBlock(format) {
    return DocsProfile.of(format).constantsBlock
  }

  static formatRules(format) {
    return DocsProfile.of(format).formatRules
  }

  static treeRules(format) {
    return [...DocsProfile.of(format).treeRules]
  }

  static shadowedNeedDoc(format) {
    return DocsProfile.of(format).shadowedNeedDoc
  }
}
