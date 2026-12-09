import { describe, expect, it } from "vitest"
import { SiteClient } from "./site-client.mjs"

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase()
    this.children = []
    this.attributes = {}
    this.listeners = {}
    this.dataset = {}
    this.classes = new Set()
    this.classList = {
      toggle: (name, on) => (on ? this.classes.add(name) : this.classes.delete(name)),
      add: (name) => this.classes.add(name),
      remove: (name) => this.classes.delete(name),
    }
    this.hidden = false
    this.open = false
    this.textContent = ""
    this.value = ""
    this.scrollTop = 0
    this.clientHeight = 100
  }

  append(...nodes) {
    this.children.push(...nodes)
  }

  replaceChildren() {
    this.children = []
  }

  addEventListener(type, handler) {
    this.listeners[type] = [...(this.listeners[type] ?? []), handler]
  }

  fire(type, event = {}) {
    for (const handler of this.listeners[type] ?? []) handler({ preventDefault() {}, ...event })
  }

  setAttribute(name, value) {
    this.attributes[name] = value
  }

  descendants() {
    return this.children.flatMap((child) => [child, ...child.descendants()])
  }

  querySelectorAll(selector) {
    if (selector === "a") return this.descendants().filter((node) => node.tagName === "A")
    return this.descendants().filter((node) => node.attributes["aria-current"] === "page")
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null
  }

  contains(node) {
    return node === this || this.descendants().includes(node)
  }

  getBoundingClientRect() {
    return { top: 0 }
  }

  blur() {}
  focus() {
    this.focused = true
  }
  select() {}
}

const setup = (page, nav, search, extra = {}, scope = "") => {
  const elements = {
    nav: new FakeElement("nav"),
    search: new FakeElement("input"),
    results: new FakeElement("div"),
    theme: new FakeElement("button"),
    menu: new FakeElement("button"),
    backdrop: new FakeElement("div"),
  }
  const html = new FakeElement("html")
  html.dataset = scope ? { root: "../", page, package: scope } : { root: "../", page }
  html.classList = {
    names: new Set(),
    toggle(name) {
      if (this.names.has(name)) this.names.delete(name)
      else this.names.add(name)
    },
    remove(name) {
      this.names.delete(name)
    },
  }
  const doc = new FakeElement("document")
  doc.documentElement = html
  doc.activeElement = null
  doc.getElementById = (id) => elements[id] ?? null
  doc.createElement = (tag) => new FakeElement(tag)
  const saved = {}
  const win = {
    DOCS_NAV: nav,
    DOCS_SEARCH: search,
    location: { href: "" },
    localStorage: { setItem: (key, value) => (saved[key] = value) },
    matchMedia: () => ({ matches: false }),
    setTimeout: (callback) => callback(),
    ...extra,
  }
  SiteClient.main(win, doc, 3)
  return { ...elements, doc, win, html, saved }
}

const NAV = {
  n: "",
  p: "",
  d: [
    { n: "lib", p: "lib", d: [], f: [{ n: "a.ts", h: "lib/a.ts.html" }] },
    { n: "app", p: "app", d: [], f: [{ n: "page.tsx", h: "app/page.tsx.html" }] },
  ],
  f: [],
}
const SEARCH = [
  ["KitDocxDocument", "lib/d.ts.html#KitDocxDocument", "symbol", "lib/d.ts"],
  ["document.ts", "lib/d.ts.html", "file", "lib/d.ts"],
  ["KitDocxImage", "lib/i.ts.html#KitDocxImage", "symbol", "lib/i.ts"],
  ["other.ts", "lib/docx/other.ts.html", "file", "lib/docx/other.ts"],
]

const PACKAGES = [
  { k: "core", n: "@kit/core", h: "packages/core/index.html" },
  { k: "widgets", n: "@kit/widgets", h: "packages/widgets/index.html" },
]
const LABELLED = [
  ["Card.tsx", "packages/widgets/src/Card.tsx.html", "file", "src/Card.tsx", "@kit/widgets"],
  [
    "KitCard",
    "packages/widgets/src/Card.tsx.html#KitCard",
    "symbol",
    "src/Card.tsx",
    "@kit/widgets",
  ],
  ["store.ts", "packages/core/src/store.ts.html", "file", "src/store.ts", "@kit/core"],
]

describe("SiteClient", () => {
  it("serialises to a self-invoking script", () => {
    const script = SiteClient.script()
    expect(script.startsWith("(function main(")).toBe(true)
    expect(script.endsWith(`)(window, document, ${SiteClient.LIMIT})\n`)).toBe(true)
    expect(() => new Function(script)).not.toThrow()
  })

  it("opens the current page's folders, marks it, and fills other folders on toggle", () => {
    const { nav } = setup("lib/a.ts.html", NAV, [])
    const [lib, app] = nav.children
    expect(lib.open).toBe(true)
    expect(nav.querySelector("[aria-current=page]").href).toBe("../lib/a.ts.html")
    expect(app.open).toBe(false)
    expect(app.children).toHaveLength(1)
    app.open = true
    app.fire("toggle")
    app.fire("toggle")
    expect(app.children).toHaveLength(2)
    expect(app.querySelectorAll("a").map((link) => link.href)).toEqual(["../app/page.tsx.html"])
  })

  it("puts a package switcher above a package's tree and follows it on change", () => {
    const { nav, win } = setup("lib/a.ts.html", NAV, [], { DOCS_PACKAGES: PACKAGES }, "widgets")
    const [label, lib, app] = nav.children
    expect(label.className).toBe("nav-pkg")
    expect(label.children[0].textContent).toBe("Package")
    const select = label.children[1]
    expect(select.children.map((option) => [option.value, option.textContent])).toEqual([
      ["packages/core/index.html", "@kit/core"],
      ["packages/widgets/index.html", "@kit/widgets"],
    ])
    expect(select.children.map((option) => option.selected)).toEqual([false, true])
    expect(select.value).toBe("packages/widgets/index.html")
    expect(lib.open).toBe(true)
    expect(app.open).toBe(false)
    select.value = "packages/core/index.html"
    select.fire("change")
    expect(win.location.href).toBe("../packages/core/index.html")
  })

  it("lists the packages in the sidebar of a page outside any package", () => {
    const { nav } = setup("index.html", undefined, [], { DOCS_PACKAGES: PACKAGES })
    expect(nav.children.map((node) => [node.tagName, node.textContent, node.href])).toEqual([
      ["P", "Packages", undefined],
      ["A", "@kit/core", "../packages/core/index.html"],
      ["A", "@kit/widgets", "../packages/widgets/index.html"],
    ])
    expect(setup("index.html", undefined, []).nav.children).toEqual([])
  })

  it("labels each result with its package and matches the package name", () => {
    const { search, results } = setup("index.html", NAV, LABELLED)
    search.value = "card"
    search.fire("input")
    const [first] = results.querySelectorAll("a")
    const where = first.children[2]
    expect(where.className).toBe("where")
    expect(where.children.map((node) => [node.className, node.textContent])).toEqual([
      ["pkg", "@kit/widgets"],
      ["path", "src/Card.tsx"],
    ])
    search.value = "kit/core"
    search.fire("input")
    expect(results.querySelectorAll("a").map((link) => link.href)).toEqual([
      "../packages/core/src/store.ts.html",
    ])
    const { search: plain, results: list } = setup("index.html", NAV, SEARCH)
    plain.value = "other"
    plain.fire("input")
    expect(
      list.querySelectorAll("a")[0].children[2].children.map((node) => node.className),
    ).toEqual(["path"])
  })

  it("ranks name prefixes first, then substrings, then path matches, up to the limit", () => {
    const { search, results } = setup("index.html", NAV, SEARCH)
    search.value = "docx"
    search.fire("input")
    expect(results.hidden).toBe(false)
    expect(results.querySelectorAll("a").map((link) => link.href)).toEqual([
      "../lib/i.ts.html#KitDocxImage",
      "../lib/d.ts.html#KitDocxDocument",
      "../lib/docx/other.ts.html",
    ])
    search.value = "zzz"
    search.fire("input")
    expect(results.children[0].textContent).toBe("No matches")
    search.value = ""
    search.fire("input")
    expect(results.hidden).toBe(true)
  })

  it("moves the selection with the arrow keys and follows it on Enter", () => {
    const { search, results, win } = setup("index.html", NAV, SEARCH)
    search.value = "kitdocx"
    search.fire("input")
    search.fire("keydown", { key: "ArrowDown" })
    expect(results.querySelectorAll("a")[1].classes.has("active")).toBe(true)
    search.fire("keydown", { key: "Enter" })
    expect(win.location.href).toBe("../lib/d.ts.html#KitDocxDocument")
    search.fire("keydown", { key: "Escape" })
    expect(search.value).toBe("")
    expect(results.hidden).toBe(true)
  })

  it("focuses the search on Cmd+K, Ctrl+K and /", () => {
    for (const event of [{ key: "k", metaKey: true }, { key: "K", ctrlKey: true }, { key: "/" }]) {
      const { doc, search } = setup("index.html", NAV, SEARCH)
      doc.fire("keydown", event)
      expect(search.focused).toBe(true)
    }
    const { doc, search } = setup("index.html", NAV, SEARCH)
    doc.activeElement = { tagName: "INPUT" }
    doc.fire("keydown", { key: "/" })
    expect(search.focused).toBeUndefined()
  })

  it("flips the theme from the system default and remembers it", () => {
    const { theme, html, saved } = setup("index.html", NAV, [])
    theme.fire("click")
    expect(html.dataset.theme).toBe("dark")
    expect(saved["docs-theme"]).toBe("dark")
    theme.fire("click")
    expect(html.dataset.theme).toBe("light")
    const dark = setup("index.html", NAV, [], { matchMedia: () => ({ matches: true }) })
    dark.theme.fire("click")
    expect(dark.html.dataset.theme).toBe("light")
  })

  it("still flips the theme when storage is unavailable", () => {
    const blocked = {
      setItem() {
        throw new Error("SecurityError")
      },
    }
    const { theme, html } = setup("index.html", NAV, [], { localStorage: blocked })
    expect(() => theme.fire("click")).not.toThrow()
    expect(html.dataset.theme).toBe("dark")
  })

  it("opens the drawer from the menu and closes it from the backdrop", () => {
    const { menu, backdrop, html } = setup("index.html", NAV, [])
    menu.fire("click")
    expect(html.classList.names.has("nav-open")).toBe(true)
    backdrop.fire("click")
    expect(html.classList.names.has("nav-open")).toBe(false)
  })

  it("copies a code block and resets the button", async () => {
    const copied = []
    const { doc } = setup("index.html", NAV, [], {
      navigator: { clipboard: { writeText: async (text) => copied.push(text) } },
    })
    const pre = { innerText: "const a = 1" }
    const block = { querySelector: () => pre }
    const button = new FakeElement("button")
    const labels = []
    Object.defineProperty(button, "textContent", {
      get: () => labels.at(-1),
      set: (value) => labels.push(value),
    })
    button.closest = (selector) => (selector === ".copy" ? button : block)
    doc.fire("click", { target: button })
    await Promise.resolve()
    await Promise.resolve()
    expect(copied).toEqual(["const a = 1"])
    expect(labels).toEqual(["Copied", "Copy"])
    doc.fire("click", { target: { closest: () => null } })
    expect(copied).toHaveLength(1)
  })

  it("boots the saved theme before paint and ignores anything else", () => {
    const run = (stored) => {
      const html = { dataset: {} }
      const storage = {
        getItem: () => {
          if (stored instanceof Error) throw stored
          return stored
        },
      }
      new Function("localStorage", "document", SiteClient.boot())(storage, {
        documentElement: html,
      })
      return html.dataset.theme
    }
    expect(run("dark")).toBe("dark")
    expect(run("light")).toBe("light")
    expect(run("purple")).toBeUndefined()
    expect(run(null)).toBeUndefined()
    expect(run(new Error("blocked"))).toBeUndefined()
  })
})
