export class SiteStyle {
  static LIGHT = {
    "--bg": "#ffffff",
    "--bg-soft": "#f7f8fb",
    "--panel": "#ffffff",
    "--panel-hover": "#fafbff",
    "--text": "#0f172a",
    "--text-soft": "#334155",
    "--muted": "#64748b",
    "--faint": "#94a3b8",
    "--border": "#e6e9f0",
    "--border-strong": "#d3d8e3",
    "--accent": "#5b5bd6",
    "--accent-strong": "#4338ca",
    "--accent-soft": "rgba(91, 91, 214, 0.09)",
    "--accent-ring": "rgba(91, 91, 214, 0.28)",
    "--code-bg": "#f1f3f8",
    "--code-surface": "#fbfbfd",
    "--glow": "rgba(124, 108, 255, 0.16)",
    "--shadow": "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.05)",
    "--shadow-pop": "0 12px 40px rgba(15, 23, 42, 0.16)",
    "--warn-bg": "#fff8eb",
    "--warn-border": "#f5c26b",
    "--warn-text": "#8a5300",
    "--gone": "#a3acbd",
  }

  static DARK = {
    "--bg": "#0b0d12",
    "--bg-soft": "#0f1219",
    "--panel": "#12151d",
    "--panel-hover": "#161a24",
    "--text": "#e7e9ef",
    "--text-soft": "#c5cad6",
    "--muted": "#949cae",
    "--faint": "#656d80",
    "--border": "#1f2430",
    "--border-strong": "#2b3140",
    "--accent": "#8b8cff",
    "--accent-strong": "#b4b5ff",
    "--accent-soft": "rgba(139, 140, 255, 0.12)",
    "--accent-ring": "rgba(139, 140, 255, 0.35)",
    "--code-bg": "#181c27",
    "--code-surface": "#0f1219",
    "--glow": "rgba(124, 108, 255, 0.22)",
    "--shadow": "0 1px 2px rgba(0, 0, 0, 0.3), 0 4px 16px rgba(0, 0, 0, 0.25)",
    "--shadow-pop": "0 16px 48px rgba(0, 0, 0, 0.55)",
    "--warn-bg": "#2a1f0b",
    "--warn-border": "#7a5414",
    "--warn-text": "#f5c26b",
    "--gone": "#5b6375",
  }

  static TONES = {
    light: {
      blue: ["#eff5ff", "#1d4ed8", "#cfe0ff"],
      amber: ["#fff6e6", "#a15c00", "#fbdca6"],
      green: ["#ecfbf3", "#0f7a45", "#c3efd6"],
      violet: ["#f4f0ff", "#6d3fd8", "#ddd2ff"],
      slate: ["#f2f4f7", "#475467", "#dde2ea"],
      neutral: ["#f5f6f8", "#525c6e", "#e3e6ec"],
    },
    dark: {
      blue: ["rgba(96,140,255,.13)", "#9dbbff", "rgba(96,140,255,.28)"],
      amber: ["rgba(245,170,60,.12)", "#f5c26b", "rgba(245,170,60,.28)"],
      green: ["rgba(52,199,120,.12)", "#7ee2ac", "rgba(52,199,120,.26)"],
      violet: ["rgba(150,120,255,.14)", "#c4b2ff", "rgba(150,120,255,.3)"],
      slate: ["rgba(148,163,184,.12)", "#b4bccb", "rgba(148,163,184,.24)"],
      neutral: ["rgba(148,163,184,.1)", "#a5adbd", "rgba(148,163,184,.2)"],
    },
  }

  static vars(tokens) {
    return Object.entries(tokens)
      .map(([name, value]) => `${name}: ${value};`)
      .join(" ")
  }

  static tones(mode) {
    return Object.entries(SiteStyle.TONES[mode])
      .map(
        ([tone, [bg, fg, border]]) =>
          `--${tone}-bg: ${bg}; --${tone}-fg: ${fg}; --${tone}-bd: ${border};`,
      )
      .join(" ")
  }

  static theme() {
    const light = `${SiteStyle.vars(SiteStyle.LIGHT)} ${SiteStyle.tones("light")}`
    const dark = `${SiteStyle.vars(SiteStyle.DARK)} ${SiteStyle.tones("dark")}`
    return `:root { color-scheme: light; ${light} }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; ${dark} } }
:root[data-theme="dark"] { color-scheme: dark; ${dark} }
`
  }

  static darkCode() {
    const on = (scope) =>
      `${scope} .shiki, ${scope} .shiki span { color: var(--shiki-dark) !important; }`
    return `@media (prefers-color-scheme: dark) { ${on(':root:not([data-theme="light"])')} }
${on(':root[data-theme="dark"]')}
`
  }

  static css() {
    return `${SiteStyle.theme()}${SiteStyle.BASE}${SiteStyle.darkCode()}`
  }

  static BASE = `:root {
  --font: "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --mono: "JetBrains Mono", "SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --top: 60px;
  --radius: 12px;
}
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: calc(var(--top) + 16px); }
html, body { margin: 0; }
body { background: var(--bg); color: var(--text); font: 15px/1.65 var(--font); font-feature-settings: "cv11", "ss01", "ss03"; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
a { color: var(--accent); text-decoration: none; }
a:hover { color: var(--accent-strong); }
::selection { background: var(--accent-ring); }
.icon { width: 16px; height: 16px; flex: none; }
kbd, .kbd { font: 500 11px/1 var(--font); color: var(--muted); background: var(--bg-soft); border: 1px solid var(--border); border-bottom-width: 2px; border-radius: 6px; padding: 3px 6px; }

/* top bar */
.top { position: sticky; top: 0; z-index: 30; height: var(--top); display: flex; align-items: center; gap: 14px; padding: 0 20px; background: color-mix(in srgb, var(--bg) 78%, transparent); backdrop-filter: saturate(180%) blur(14px); -webkit-backdrop-filter: saturate(180%) blur(14px); border-bottom: 1px solid var(--border); }
.brand { display: flex; align-items: center; gap: 10px; color: var(--text); font-weight: 650; letter-spacing: -0.01em; white-space: nowrap; }
.brand:hover { color: var(--text); }
.logo { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: #fff; font: 700 13px/1 var(--mono); background: linear-gradient(135deg, #7c6cff 0%, #5b5bd6 45%, #2f8cff 100%); box-shadow: 0 4px 12px rgba(91, 91, 214, 0.35), inset 0 1px 0 rgba(255,255,255,.25); }
.brand-sub { color: var(--muted); font-weight: 500; }
.search { position: relative; flex: 1; max-width: 520px; margin-left: 12px; display: flex; align-items: center; }
.search > .icon { position: absolute; left: 12px; color: var(--faint); pointer-events: none; }
.search input { width: 100%; height: 38px; padding: 0 64px 0 36px; font: inherit; font-size: 14px; color: var(--text); background: var(--bg-soft); border: 1px solid var(--border); border-radius: 10px; outline: none; transition: border-color .15s, box-shadow .15s, background .15s; }
.search input::placeholder { color: var(--faint); }
.search input:focus { background: var(--panel); border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.search input::-webkit-search-cancel-button { display: none; }
.search .kbd { position: absolute; right: 10px; }
.top-links { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.top-links a { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 8px; color: var(--text-soft); font-size: 14px; font-weight: 500; }
.top-links a:hover { background: var(--bg-soft); color: var(--text); }
.icon-btn { display: inline-grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--text-soft); cursor: pointer; }
.icon-btn:hover { background: var(--bg-soft); border-color: var(--border); color: var(--text); }
.icon-btn .icon { width: 18px; height: 18px; }
.theme-btn .moon { display: none; }
:root[data-theme="dark"] .theme-btn .sun { display: none; }
:root[data-theme="dark"] .theme-btn .moon { display: block; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .theme-btn .sun { display: none; } :root:not([data-theme="light"]) .theme-btn .moon { display: block; } }
.menu-btn { display: none; }

/* search results */
#results { position: absolute; top: 46px; left: 0; right: 0; max-height: min(70vh, 560px); overflow-y: auto; padding: 6px; background: var(--panel); border: 1px solid var(--border); border-radius: 14px; box-shadow: var(--shadow-pop); }
#results a { display: grid; grid-template-columns: 62px minmax(0, 1fr); align-items: center; gap: 2px 12px; padding: 8px 10px; border-radius: 9px; color: var(--text); }
#results a.active, #results a:hover { background: var(--accent-soft); }
#results .kind { grid-row: span 2; justify-self: start; font: 600 10px/1 var(--font); letter-spacing: .06em; text-transform: uppercase; padding: 4px 6px; border-radius: 6px; background: var(--slate-bg); color: var(--slate-fg); }
#results .kind-symbol { background: var(--violet-bg); color: var(--violet-fg); }
#results .kind-guide { background: var(--green-bg); color: var(--green-fg); }
#results .name { font: 500 13px/1.4 var(--mono); overflow-wrap: anywhere; }
#results .where { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; font-size: 12px; color: var(--muted); }
#results .pkg { flex: none; font: 600 10.5px/1 var(--font); padding: 3px 6px; border-radius: 6px; background: var(--blue-bg); color: var(--blue-fg); }
#results .path { min-width: 0; overflow-wrap: anywhere; }
#results .empty { margin: 0; padding: 14px; text-align: center; color: var(--muted); }

/* layout */
.layout { display: grid; grid-template-columns: 288px minmax(0, 1fr) 232px; }
main { min-width: 0; padding: 32px 48px 120px; }
#nav { position: sticky; top: var(--top); height: calc(100vh - var(--top)); overflow-y: auto; padding: 18px 10px 48px 14px; border-right: 1px solid var(--border); background: var(--bg); font-size: 13.5px; scrollbar-width: thin; }
#nav details > summary { list-style: none; display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 7px; color: var(--text-soft); font-weight: 500; cursor: pointer; white-space: nowrap; user-select: none; }
#nav details > summary::-webkit-details-marker { display: none; }
#nav details > summary::before { content: ""; width: 14px; height: 14px; flex: none; background: currentColor; opacity: .55; transition: transform .15s; -webkit-mask: var(--chev) center / 14px no-repeat; mask: var(--chev) center / 14px no-repeat; }
#nav details[open] > summary::before { transform: rotate(90deg); }
#nav details > summary:hover { background: var(--bg-soft); color: var(--text); }
.nav-children { margin-left: 14px; padding-left: 8px; border-left: 1px solid var(--border); }
.nav-file { display: flex; align-items: center; gap: 7px; padding: 3px 8px; border-radius: 7px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nav-file::before { content: ""; width: 13px; height: 13px; flex: none; background: currentColor; opacity: .5; -webkit-mask: var(--doc) center / 13px no-repeat; mask: var(--doc) center / 13px no-repeat; }
.nav-file:hover { background: var(--bg-soft); color: var(--text); }
.nav-file[aria-current=page] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.nav-file[aria-current=page]::before { opacity: 1; }
.nav-title { margin: 0 0 8px; padding: 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
.nav-pkg { display: flex; flex-direction: column; margin: 0 0 14px; padding: 0 0 14px; border-bottom: 1px solid var(--border); }
.nav-select { width: 100%; height: 34px; padding: 0 10px; font: 500 13.5px/1 var(--font); color: var(--text); background: var(--bg-soft); border: 1px solid var(--border); border-radius: 9px; outline: none; cursor: pointer; }
.nav-select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.nav-pkg-link { padding: 6px 8px; color: var(--text-soft); font-weight: 500; }
.nav-pkg-link::before { -webkit-mask-image: var(--pkg); mask-image: var(--pkg); }
:root { --chev: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m9 6 6 6-6 6'/%3E%3C/svg%3E"); --doc: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z'/%3E%3Cpath d='M14 3v5h5'/%3E%3C/svg%3E"); --pkg: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21 8-9-5-9 5 9 5z'/%3E%3Cpath d='M3 8v8l9 5 9-5V8'/%3E%3Cpath d='M12 13v8'/%3E%3C/svg%3E"); }

/* table of contents */
.toc { position: sticky; top: var(--top); height: calc(100vh - var(--top)); overflow-y: auto; padding: 32px 20px 40px 16px; font-size: 13px; scrollbar-width: thin; }
.toc-title { margin: 0 0 10px; font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
.toc ul { list-style: none; margin: 0; padding: 0; border-left: 1px solid var(--border); }
.toc li a { display: block; margin-left: -1px; padding: 4px 0 4px 12px; border-left: 2px solid transparent; color: var(--muted); overflow-wrap: anywhere; line-height: 1.45; transition: color .15s, border-color .15s; }
.toc li.d3 a { padding-left: 24px; }
.toc li.sym a { font: 12.5px/1.45 var(--mono); }
.toc li a:hover { color: var(--text); }
.toc li a.active { color: var(--accent); border-left-color: var(--accent); font-weight: 500; }

/* page chrome */
.crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; margin-bottom: 18px; font-size: 13px; color: var(--faint); }
.crumbs a { padding: 2px 6px; border-radius: 6px; color: var(--muted); }
.crumbs a:hover { background: var(--bg-soft); color: var(--text); }
.crumbs .sep { opacity: .6; }
.eyebrow { font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); margin-bottom: 6px; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 4px 0 22px; }
.chip { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 999px; font-size: 12px; font-weight: 500; white-space: nowrap; background: var(--neutral-bg); color: var(--neutral-fg); border: 1px solid var(--neutral-bd); }
.chip-blue { background: var(--blue-bg); color: var(--blue-fg); border-color: var(--blue-bd); }
.chip-amber { background: var(--amber-bg); color: var(--amber-fg); border-color: var(--amber-bd); }
.chip-green { background: var(--green-bg); color: var(--green-fg); border-color: var(--green-bd); }
.chip-violet { background: var(--violet-bg); color: var(--violet-fg); border-color: var(--violet-bd); }
.chip-slate { background: var(--slate-bg); color: var(--slate-fg); border-color: var(--slate-bd); }
.source-btn { display: inline-flex; align-items: center; gap: 7px; height: 28px; max-width: 100%; padding: 0 11px; margin-left: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--panel); color: var(--text-soft); font: 12.5px/1 var(--mono); box-shadow: var(--shadow); }
.source-btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
a.source-btn:hover { border-color: var(--accent); color: var(--accent); }
.callout { display: flex; gap: 12px; margin: 0 0 24px; padding: 14px 16px; border-radius: var(--radius); border: 1px solid var(--warn-border); background: var(--warn-bg); color: var(--warn-text); }
.callout .icon { width: 18px; height: 18px; margin-top: 2px; }
.callout p { margin: 2px 0 0; color: var(--text-soft); }

/* document */
.doc { max-width: 860px; overflow-wrap: anywhere; color: var(--text-soft); }
.doc h1, .doc h2, .doc h3, .doc h4 { color: var(--text); position: relative; }
.doc h1 { margin: 0 0 10px; font-size: 34px; line-height: 1.15; font-weight: 700; letter-spacing: -0.025em; }
.doc h2 { margin: 44px 0 12px; font-size: 21px; line-height: 1.3; font-weight: 650; letter-spacing: -0.015em; }
.doc h3 { margin: 28px 0 8px; font-size: 16.5px; font-weight: 600; }
.doc h4 { margin: 22px 0 6px; font-size: 15px; font-weight: 600; }
.doc p { margin: 0 0 14px; }
.doc .meta + p, .doc .callout + p { font-size: 16.5px; line-height: 1.7; color: var(--text-soft); }
.doc ul, .doc ol { padding-left: 22px; margin: 0 0 16px; }
.doc li { margin: 5px 0; }
.doc li::marker { color: var(--faint); }
.doc strong { color: var(--text); font-weight: 600; }
.doc hr { border: 0; height: 1px; background: var(--border); margin: 32px 0; }
.doc blockquote { margin: 0 0 16px; padding: 4px 16px; border-left: 3px solid var(--accent-ring); color: var(--muted); }
.anchor { margin-left: 8px; color: var(--faint); font-weight: 400; opacity: 0; transition: opacity .15s; text-decoration: none; }
.doc :is(h2, h3, h4):hover .anchor, .anchor:focus { opacity: 1; }
.anchor:hover { color: var(--accent); }
.doc :not(pre) > code { font: 500 .86em/1.4 var(--mono); padding: .12em .42em; border-radius: 6px; background: var(--code-bg); color: var(--text); border: 1px solid var(--border); }
.doc a.sym > code, .doc a.ref > code { color: var(--accent); background: var(--accent-soft); border-color: transparent; transition: background .15s, box-shadow .15s; }
.doc a.sym:hover > code, .doc a.ref:hover > code { box-shadow: 0 0 0 1px var(--accent-ring); }
.doc code.gone { color: var(--gone); background: transparent; border-style: dashed; text-decoration: line-through; text-decoration-color: var(--gone); }

/* sections */
.sec { margin: 0; }
.sec-symbol { margin: 22px 0; padding: 4px 26px 12px; border: 1px solid var(--border); border-radius: 16px; background: var(--panel); box-shadow: var(--shadow); transition: border-color .2s; }
.sec-symbol:hover { border-color: var(--border-strong); }
.sec-symbol > h2 { margin: 18px 0 14px; padding-bottom: 14px; border-bottom: 1px solid var(--border); font-size: 18px; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.sec-symbol > h2 > code:first-child { font: 600 18px/1.3 var(--mono) !important; color: var(--text) !important; background: none !important; border: 0 !important; padding: 0 !important; }
.sec-symbol > h2::before { content: "export"; font: 600 10.5px/1 var(--font); letter-spacing: .06em; text-transform: uppercase; color: var(--accent); background: var(--accent-soft); padding: 5px 7px; border-radius: 6px; margin-right: 4px; }
.sec-security { margin: 32px 0; padding: 2px 22px 8px; border-radius: 16px; border: 1px solid var(--amber-bd); background: var(--amber-bg); }
.sec-security > h2 { font-size: 16px; margin: 16px 0 10px; color: var(--amber-fg); display: flex; align-items: center; gap: 8px; }
.sec-security > h2::before { content: ""; width: 18px; height: 18px; background: currentColor; -webkit-mask: var(--shield) center / 18px no-repeat; mask: var(--shield) center / 18px no-repeat; }
:root { --shield: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3 4 6v6c0 5 3.4 8.6 8 9.9 4.6-1.3 8-4.9 8-9.9V6z'/%3E%3Cpath d='m9 12 2 2 4-4'/%3E%3C/svg%3E"); }
.sec-tests > h2, .sec-used-by > h2, .sec-suppressions > h2, .sec-rationale > h2 { font-size: 13px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding-top: 26px; border-top: 1px solid var(--border); }

/* code */
.codeblock { margin: 6px 0 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--code-surface); overflow: hidden; }
.code-head { display: flex; align-items: center; justify-content: space-between; height: 34px; padding: 0 8px 0 14px; border-bottom: 1px solid var(--border); background: var(--bg-soft); }
.code-lang { font: 600 10.5px/1 var(--font); letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
.copy { height: 24px; padding: 0 9px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--muted); font: 500 12px/1 var(--font); cursor: pointer; transition: all .15s; }
.copy:hover { background: var(--panel); border-color: var(--border); color: var(--text); }
.copy.done { color: var(--green-fg); }
.codeblock pre.shiki { margin: 0; padding: 14px 18px; overflow-x: auto; background: transparent !important; font: 13px/1.65 var(--mono); tab-size: 2; }
.shiki, .shiki span { color: var(--shiki-light); }

/* tables */
.scroll { overflow-x: auto; margin: 8px 0 20px; border: 1px solid var(--border); border-radius: var(--radius); }
.doc table { width: 100%; border-collapse: collapse; font-size: 14px; }
.doc > table, .sec > table { display: block; overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius); margin: 8px 0 20px; }
.doc th, .doc td { padding: 9px 14px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--border); }
.doc th { background: var(--bg-soft); color: var(--muted); font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap; }
.doc tr:last-child td { border-bottom: 0; }
.doc tbody tr:hover td { background: var(--panel-hover); }
.num { text-align: right !important; font-variant-numeric: tabular-nums; }
.bar-cell { display: flex; align-items: center; gap: 10px; min-width: 150px; }
.bar { flex: 1; height: 6px; border-radius: 999px; background: var(--code-bg); overflow: hidden; }
.bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #7c6cff, #2f8cff); }
.bar-cell .pct { width: 38px; text-align: right; font-variant-numeric: tabular-nums; color: var(--text); font-weight: 500; }

/* hero, stats, cards, rows */
.hero { position: relative; margin: -8px 0 28px; padding: 36px 0 8px; }
.hero { isolation: isolate; }
.hero::before { content: ""; position: absolute; inset: -56px -24px auto -24px; height: 320px; z-index: -1; background: radial-gradient(closest-side at 24% 50%, var(--glow), transparent), radial-gradient(closest-side at 72% 36%, rgba(47, 140, 255, .09), transparent); pointer-events: none; }
.hero h1 { font-size: 44px; letter-spacing: -0.035em; margin-bottom: 12px; background: linear-gradient(180deg, var(--text) 30%, color-mix(in srgb, var(--text) 65%, var(--accent))); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lead { font-size: 17px; line-height: 1.65; color: var(--muted); max-width: 640px; margin: 0 0 8px; }
.built { font-size: 13px; color: var(--faint); margin: 0; }
.page-head { margin-bottom: 24px; }
.page-head h1 { display: flex; align-items: center; gap: 12px; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin: 8px 0 36px; }
.stat { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 18px 18px 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--panel); box-shadow: var(--shadow); color: var(--text); transition: border-color .2s, transform .2s; }
a.stat:hover { border-color: var(--accent-ring); transform: translateY(-1px); color: var(--text); }
.stat-icon { display: grid; place-items: center; width: 32px; height: 32px; margin-bottom: 8px; border-radius: 9px; }
.stat-icon .icon { width: 17px; height: 17px; }
.stat-value { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; line-height: 1.1; }
.stat-label { font-size: 13px; color: var(--muted); }
.tone-blue { background: var(--blue-bg); color: var(--blue-fg); }
.tone-green { background: var(--green-bg); color: var(--green-fg); }
.tone-amber { background: var(--amber-bg); color: var(--amber-fg); }
.tone-violet { background: var(--violet-bg); color: var(--violet-fg); }
.list-h { font-size: 13px !important; font-weight: 600 !important; letter-spacing: .08em; text-transform: uppercase; color: var(--muted) !important; margin: 32px 0 12px !important; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.card { display: flex; gap: 12px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--shadow); transition: border-color .2s, transform .2s, background .2s; min-width: 0; }
.card:hover { border-color: var(--accent-ring); background: var(--panel-hover); transform: translateY(-1px); color: var(--text); }
.card-icon { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 9px; background: var(--accent-soft); color: var(--accent); }
.card-body { display: flex; flex-direction: column; min-width: 0; }
.card-title { font-weight: 600; font-size: 14.5px; }
.card-meta { font-size: 12.5px; color: var(--muted); }
.pkg-cards { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
.pkg-card { padding: 18px; }
.card-desc { margin: 4px 0 10px; font-size: 13.5px; line-height: 1.5; color: var(--text-soft); }
.card-sub { margin-top: 4px; font-size: 12px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rows { list-style: none; padding: 0 !important; margin: 0; border: 1px solid var(--border); border-radius: 14px; background: var(--panel); overflow: hidden; box-shadow: var(--shadow); }
.rows li { margin: 0 !important; }
.rows li + li { border-top: 1px solid var(--border); }
.row { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: start; gap: 12px; padding: 12px 16px; color: var(--text); }
.row:hover { background: var(--panel-hover); color: var(--text); }
.row > .icon { margin-top: 3px; color: var(--faint); }
.row:hover > .icon { color: var(--accent); }
.row-main { display: flex; flex-direction: column; min-width: 0; }
.row-title { font: 500 13.5px/1.5 var(--mono); }
.row-sub { font-size: 13px; color: var(--muted); line-height: 1.5; margin-top: 2px; }
.row-tags { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 280px; }
.doc details { margin: 8px 0; border: 1px solid var(--border); border-radius: 12px; background: var(--panel); }
.doc details > summary { display: flex; align-items: center; gap: 8px; padding: 10px 14px; cursor: pointer; font: 500 13.5px/1.4 var(--mono); color: var(--text); list-style: none; }
.doc details > summary::-webkit-details-marker { display: none; }
.doc details > summary::before { content: ""; width: 14px; height: 14px; background: var(--muted); -webkit-mask: var(--chev) center / 14px no-repeat; mask: var(--chev) center / 14px no-repeat; transition: transform .15s; }
.doc details[open] > summary::before { transform: rotate(90deg); }
.doc details > ul { margin: 0; padding: 4px 16px 12px 40px; font-size: 13.5px; }
.count { margin-left: auto; font: 600 11.5px/1 var(--font); padding: 4px 8px; border-radius: 999px; background: var(--bg-soft); color: var(--muted); border: 1px solid var(--border); }

/* mobile */
.backdrop { display: none; }
@media (max-width: 1240px) { .layout { grid-template-columns: 272px minmax(0, 1fr); } .toc { display: none; } }
@media (max-width: 920px) {
  .layout { display: block; }
  .menu-btn { display: inline-grid; }
  #nav { position: fixed; top: var(--top); left: 0; z-index: 25; width: min(320px, 86vw); height: calc(100vh - var(--top)); transform: translateX(-100%); visibility: hidden; transition: transform .22s ease, visibility 0s linear .22s; }
  :root.nav-open #nav { transform: none; visibility: visible; box-shadow: var(--shadow-pop); transition: transform .22s ease; }
  :root.nav-open .backdrop { display: block; position: fixed; inset: var(--top) 0 0 0; z-index: 20; background: rgba(8, 10, 16, .4); backdrop-filter: blur(2px); }
  main { padding: 22px 16px 80px; }
  .top { padding: 0 12px; gap: 8px; }
  .search { margin-left: 0; }
  .search .kbd, .brand-text, .top-links a span { display: none; }
  .doc h1 { font-size: 28px; }
  .hero h1 { font-size: 34px; }
  .hero::before { left: -16px; right: -16px; }
  .sec-symbol { padding: 2px 16px 8px; }
  .source-btn { margin-left: 0; }
  .row { grid-template-columns: 18px minmax(0, 1fr); }
  .row-tags { grid-column: 2; justify-content: flex-start; }
}
`
}
