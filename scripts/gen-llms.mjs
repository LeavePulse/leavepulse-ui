// The kit described for an AI agent writing code against it: one catalogue
// (ai/catalog.json) that the MCP server (ai/mcp.mjs) answers from, and the
// same as text (ai/llms.txt, an index; ai/llms-full.txt, everything). Built
// from what already exists, so it cannot drift: each component's own doc
// comment, its props/events/slots from preview/playground/meta.json (run
// gen:meta first), and the preview's pages for descriptions and examples.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
const meta = JSON.parse(readFileSync(join(root, "preview/playground/meta.json"), "utf8"))
const sections = JSON.parse(readFileSync(join(root, "preview/playground/sections.json"), "utf8"))

/* The first block comment of a component's <script setup>: what it is for. */
function docComment(file) {
  const src = readFileSync(file, "utf8")
  const setup = src.indexOf("<script setup")
  let body = setup >= 0 ? src.slice(setup) : src
  // Only the header: a comment further down describes some detail, not the component.
  const firstImport = body.search(/\nimport /)
  if (firstImport >= 0) body = body.slice(0, firstImport)
  const m = /\/\*\s*\n([\s\S]*?)\*\//.exec(body)
  if (!m) return ""
  return m[1]
    .split("\n")
    .map((l) => l.replace(/^\s*\* ?/, ""))
    .join("\n")
    .trim()
}

/* A preview page's literal fields, read with the TypeScript parser (the files import .vue, so they cannot be run here). */
function readEntry(file) {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
  let obj
  sf.forEachChild((node) => {
    if (!ts.isExportAssignment(node)) return
    let e = node.expression
    while (ts.isSatisfiesExpression(e) || ts.isAsExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression
    if (ts.isObjectLiteralExpression(e)) obj = e
  })
  if (!obj) return null
  const out = {}
  for (const p of obj.properties) {
    if (!ts.isPropertyAssignment(p) && !ts.isShorthandPropertyAssignment(p)) continue
    const key = p.name.getText(sf)
    const init = ts.isPropertyAssignment(p) ? p.initializer : null
    if (!init) continue
    if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) out[key] = init.text
    else if (key === "components" && ts.isObjectLiteralExpression(init)) {
      out.components = init.properties.map((q) => q.name?.getText(sf)).filter(Boolean)
    }
  }
  return out
}

// Inner parts of a component are not in the catalogue: an app cannot import them.
const exported = {}
for (const [module, entry] of [["@leavepulse/ui", "src/index.ts"], ["@leavepulse/ui/editor", "src/editor/index.ts"]]) {
  exported[module] = new Set(readFileSync(join(root, entry), "utf8").match(/\bLp[A-Z]\w*/g))
}

const components = {}
for (const [dir, module] of [["src/components", "@leavepulse/ui"], ["src/editor", "@leavepulse/ui/editor"]]) {
  for (const file of readdirSync(join(root, dir)).filter((f) => /^Lp.*\.vue$/.test(f))) {
    const name = file.replace(/\.vue$/, "")
    if (!exported[module].has(name)) continue
    const m = meta[name] ?? {}
    components[name] = {
      name,
      import: `import { ${name} } from "${module}"`,
      summary: "",
      doc: docComment(join(root, dir, file)),
      props: (m.props ?? []).map(({ name, type, required, default: def, description }) => ({ name, type, required, default: def, description })),
      events: (m.events ?? []).map(({ name, type, description }) => ({ name, type, description })),
      slots: (m.slots ?? []).map(({ name, type, description }) => ({ name, type, description })),
      ui: m.ui,
      examples: [],
      section: undefined,
    }
  }
}

const pages = []
const entriesDir = join(root, "preview/playground/entries")
for (const section of readdirSync(entriesDir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const file of readdirSync(join(entriesDir, section.name)).filter((f) => f.endsWith(".ts")).sort()) {
    const entry = readEntry(join(entriesDir, section.name, file))
    if (!entry?.name) continue
    const id = file.replace(/\.ts$/, "")
    const page = { id, section: section.name, name: entry.name, description: entry.description ?? "", template: entry.template ?? "", components: (entry.components ?? []).filter((c) => c in components) }
    pages.push(page)
    page.components.forEach((c) => components[c].examples.push({ page: id, title: entry.name, template: page.template, section: section.name, description: page.description, first: page.components[0] === c }))
  }
}
// Each component's own page: the one named after it, else one that lists it first.
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "")
for (const c of Object.values(components)) {
  const base = norm(c.name.replace(/^Lp/, ""))
  const score = (ex) => (norm(ex.page) === base ? 3 : norm(ex.title) === base ? 3 : norm(ex.title).startsWith(base) || norm(ex.page).startsWith(base) ? 2 : ex.first ? 1 : 0)
  c.examples.sort((a, b) => score(b) - score(a))
  const own = c.examples[0]
  if (own && score(own) > 0) {
    c.section = own.section
    c.pageSummary = own.description.split("\n")[0]
  } else if (own) c.fallbackSummary = own.description.split("\n")[0]
  c.examples = c.examples.map(({ page, title, template }) => ({ page, title, template }))
}

// The component's own doc comment says what it is; a page's lead line stands in when it has none.
for (const c of Object.values(components)) {
  const own = c.doc.split("\n\n")[0].replace(/\s+/g, " ").trim()
  c.summary = (c.pageSummary || (own && !own.startsWith("<") ? own : "") || c.fallbackSummary || "").slice(0, 240)
  delete c.pageSummary
  delete c.fallbackSummary
}

const composables = readFileSync(join(root, "src/index.ts"), "utf8")
  .match(/export \{[^}]*\}/g)
  .flatMap((block) => block.slice(8, -1).split(",").map((s) => s.trim().split(" as ").pop()))
  .filter((n) => n && /^(use[A-Z]|v[A-Z]|confirm$|confetti$|toast$|lpConfig$|defineTheme$)/.test(n))

const migrations = readdirSync(join(root, "docs/migrations")).map((f) => ({ id: f.replace(/\.md$/, ""), text: readFileSync(join(root, "docs/migrations", f), "utf8") }))

const catalog = {
  package: pkg.name,
  version: pkg.version,
  sections: sections.map(({ id, title, lead }) => ({ id, title, lead })),
  components: Object.values(components).sort((a, b) => a.name.localeCompare(b.name)),
  pages,
  composables: [...new Set(composables)].sort(),
  migrations,
}

const out = join(root, "ai")
mkdirSync(out, { recursive: true })
writeFileSync(join(out, "catalog.json"), JSON.stringify(catalog))

const sectionTitle = Object.fromEntries(sections.map((s) => [s.id, s.title]))
const index = [
  `# ${pkg.name} ${pkg.version}`,
  "",
  "> A Vue 3 component kit (Tailwind v4, reka-ui) for app panels and launchers: forms, data, logs, overlays, motion, theming and sounds. Every component takes `class` (merged, the consumer wins) and most take a `ui` prop of per-part classes (`data-part` names them); app-wide defaults go in `lpConfig({ ui, labels, look, sound })`. Mount `<LpApp>` at the root for toasts, confirm() and useOverlay().",
  "",
  "Full reference: llms-full.txt beside this file. MCP server: `npx -y -p @leavepulse/ui leavepulse-ui-mcp` (tools: search_components, get_component, get_example, list_components, get_migration).",
  "",
]
for (const s of sections) {
  const list = catalog.components.filter((c) => c.section === s.id)
  if (!list.length) continue
  index.push(`## ${s.title}`, "")
  for (const c of list) index.push(`- ${c.name}: ${c.summary.replace(/\s+/g, " ").slice(0, 200)}`)
  index.push("")
}
const rest = catalog.components.filter((c) => !c.section)
if (rest.length) index.push("## Other", "", ...rest.map((c) => `- ${c.name}: ${c.summary.replace(/\s+/g, " ").slice(0, 200)}`), "")
index.push("## Composables and helpers", "", catalog.composables.join(", "), "")
writeFileSync(join(out, "llms.txt"), index.join("\n"))

const full = [index.slice(0, 3).join("\n"), ""]
for (const c of catalog.components) {
  full.push(`## ${c.name}`, "", c.import, "")
  if (c.section) full.push(`Section: ${sectionTitle[c.section] ?? c.section}`, "")
  if (c.doc) full.push(c.doc, "")
  if (c.props.length) {
    full.push("Props:")
    for (const p of c.props) full.push(`- ${p.name}${p.required ? "" : "?"}: ${p.type.replace(/ \| undefined$/, "")}${p.default ? ` = ${p.default}` : ""}${p.description ? ` — ${p.description.replace(/\s+/g, " ")}` : ""}`)
    full.push("")
  }
  if (c.events.length) full.push("Events: " + c.events.map((e) => `${e.name} ${e.type}`).join("; "), "")
  if (c.slots.length) full.push("Slots: " + c.slots.map((s) => `#${s.name}${s.type && s.type !== "{}" ? ` ${s.type}` : ""}`).join("; "), "")
  if (c.ui) full.push(`Parts (\`ui\` prop, lpConfig({ ui: { ${c.ui.key} } }), [data-part]): ${c.ui.parts.join(", ")}`, "")
  const ex = c.examples[0]
  if (ex?.template) full.push(`Example (${ex.title}):`, "```vue", ex.template.trim(), "```", "")
}
writeFileSync(join(out, "llms-full.txt"), full.join("\n"))
console.log(`ai/: ${catalog.components.length} components, ${pages.length} pages, ${catalog.composables.length} composables`)
