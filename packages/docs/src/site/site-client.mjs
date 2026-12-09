export class SiteClient {
  static LIMIT = 40

  static main = function main(win, doc, limit) {
    const html = doc.documentElement
    const root = html.dataset.root || ""
    const current = html.dataset.page || ""
    const scope = html.dataset.package || ""
    const packages = win.DOCS_PACKAGES || []
    const make = (tag, props, text) => {
      const el = doc.createElement(tag)
      Object.assign(el, props || {})
      if (text !== undefined) el.textContent = text
      return el
    }
    const fill = (node, parent) => {
      for (const dir of node.d || []) {
        const details = make("details", { className: "nav-dir" })
        const summary = make("summary", {}, dir.n)
        details.append(summary)
        const inside = current.startsWith(`${dir.p}/`)
        let filled = false
        const open = () => {
          if (filled) return
          filled = true
          const list = make("div", { className: "nav-children" })
          fill(dir, list)
          details.append(list)
        }
        details.addEventListener("toggle", () => details.open && open())
        if (inside) {
          open()
          details.open = true
        }
        parent.append(details)
      }
      for (const file of node.f || []) {
        const link = make("a", { href: root + file.h, className: "nav-file" }, file.n)
        if (file.h === current) link.setAttribute("aria-current", "page")
        parent.append(link)
      }
    }
    const nav = doc.getElementById("nav")
    if (nav && scope && packages.length) {
      const label = make("label", { className: "nav-pkg" })
      label.append(make("span", { className: "nav-title" }, "Package"))
      const select = make("select", { className: "nav-select" })
      let chosen = ""
      for (const pkg of packages) {
        select.append(make("option", { value: pkg.h, selected: pkg.k === scope }, pkg.n))
        if (pkg.k === scope) chosen = pkg.h
      }
      select.value = chosen
      select.addEventListener("change", () => {
        win.location.href = root + select.value
      })
      label.append(select)
      nav.append(label)
    }
    if (nav && !win.DOCS_NAV && packages.length) {
      nav.append(make("p", { className: "nav-title" }, "Packages"))
      for (const pkg of packages) {
        nav.append(make("a", { href: root + pkg.h, className: "nav-file nav-pkg-link" }, pkg.n))
      }
    }
    if (nav && win.DOCS_NAV) {
      fill(win.DOCS_NAV, nav)
      const active = nav.querySelector("[aria-current=page]")
      if (active) {
        const offset = active.getBoundingClientRect().top - nav.getBoundingClientRect().top
        nav.scrollTop += offset - nav.clientHeight / 2
      }
    }
    const input = doc.getElementById("search")
    const list = doc.getElementById("results")
    const entries = win.DOCS_SEARCH || []
    let selected = 0
    const mark = () => {
      const items = list.querySelectorAll("a")
      items.forEach((item, index) => item.classList.toggle("active", index === selected))
    }
    const run = () => {
      const query = input.value.trim().toLowerCase()
      list.replaceChildren()
      selected = 0
      if (!query) {
        list.hidden = true
        return
      }
      const hits = []
      for (const entry of entries) {
        const at = entry[0].toLowerCase().indexOf(query)
        const inPath =
          entry[3].toLowerCase().includes(query) ||
          String(entry[4] || "")
            .toLowerCase()
            .includes(query)
        if (at === -1 && !inPath) continue
        hits.push([at === 0 ? 0 : at > 0 ? 1 : 2, entry[0].length, entry])
      }
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1])
      for (const [, , entry] of hits.slice(0, limit)) {
        const link = make("a", { href: root + entry[1] })
        link.append(make("span", { className: `kind kind-${entry[2]}` }, entry[2]))
        link.append(make("span", { className: "name" }, entry[0]))
        const where = make("span", { className: "where" })
        if (entry[4]) where.append(make("span", { className: "pkg" }, entry[4]))
        where.append(make("span", { className: "path" }, entry[3]))
        link.append(where)
        list.append(link)
      }
      if (!hits.length) list.append(make("p", { className: "empty" }, "No matches"))
      list.hidden = false
      mark()
    }
    if (input && list) {
      input.addEventListener("input", run)
      input.addEventListener("keydown", (event) => {
        const items = list.querySelectorAll("a")
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault()
          if (!items.length) return
          selected = (selected + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length
          mark()
          const item = items[selected]
          if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop
          else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight
          }
        } else if (event.key === "Enter" && items[selected]) {
          win.location.href = items[selected].href
        } else if (event.key === "Escape") {
          input.value = ""
          run()
          input.blur()
        }
      })
      doc.addEventListener("keydown", (event) => {
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(
          doc.activeElement && doc.activeElement.tagName,
        )
        const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k"
        if (shortcut || (event.key === "/" && !typing)) {
          event.preventDefault()
          input.focus()
          input.select()
        }
      })
      doc.addEventListener("click", (event) => {
        if (!list.contains(event.target) && event.target !== input) list.hidden = true
      })
      input.addEventListener("focus", () => input.value && run())
    }
    const save = (value) => {
      try {
        win.localStorage.setItem("docs-theme", value)
        return true
      } catch {
        return false
      }
    }
    const theme = doc.getElementById("theme")
    if (theme) {
      theme.addEventListener("click", () => {
        const system = Boolean(
          win.matchMedia && win.matchMedia("(prefers-color-scheme: dark)").matches,
        )
        const dark = html.dataset.theme ? html.dataset.theme === "dark" : system
        html.dataset.theme = dark ? "light" : "dark"
        save(html.dataset.theme)
      })
    }
    const menu = doc.getElementById("menu")
    const backdrop = doc.getElementById("backdrop")
    if (menu) menu.addEventListener("click", () => html.classList.toggle("nav-open"))
    if (backdrop) backdrop.addEventListener("click", () => html.classList.remove("nav-open"))
    doc.addEventListener("click", (event) => {
      const button = event.target && event.target.closest ? event.target.closest(".copy") : null
      if (!button) return
      const block = button.closest(".codeblock")
      const pre = block ? block.querySelector("pre") : null
      const text = pre ? pre.innerText : ""
      const done = () => {
        button.textContent = "Copied"
        button.classList.add("done")
        win.setTimeout(() => {
          button.textContent = "Copy"
          button.classList.remove("done")
        }, 1400)
      }
      const fallback = () => {
        const area = make("textarea", { value: text })
        doc.body.append(area)
        area.select()
        doc.execCommand("copy")
        area.remove()
        done()
      }
      if (win.navigator && win.navigator.clipboard) {
        win.navigator.clipboard.writeText(text).then(done, fallback)
      } else fallback()
    })
    const tocLinks = Array.from(doc.querySelectorAll(".toc a"))
    if (tocLinks.length && win.IntersectionObserver) {
      const byId = new Map(tocLinks.map((link) => [decodeURIComponent(link.hash.slice(1)), link]))
      const targets = [...byId.keys()].map((id) => doc.getElementById(id)).filter(Boolean)
      const visible = new Set()
      const observer = new win.IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) visible.add(entry.target)
            else visible.delete(entry.target)
          }
          const first = targets.find((target) => visible.has(target))
          if (!first) return
          const active = byId.get(first.id)
          tocLinks.forEach((link) => link.classList.toggle("active", link === active))
        },
        { rootMargin: "-72px 0px -62% 0px" },
      )
      targets.forEach((target) => observer.observe(target))
    }
  }

  static boot() {
    return 'try{var t=localStorage.getItem("docs-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}'
  }

  static script() {
    return `(${String(SiteClient.main)})(window, document, ${SiteClient.LIMIT})\n`
  }
}
