// The preview's API tables, read from the components' own types: props with
// their type, default, doc comment and the choices of a string union, plus
// events, slots and the parts `ui` restyles. Written once to preview/playground/meta.json, so the tables
// never drift from the code the way hand-written ones would.
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { createChecker } from "vue-component-meta"
import { uiOf } from "./uiParts.mjs"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
// Each folder of Lp components and the package entry it is imported from.
const sources = [
  { dir: join(root, "src/components"), module: "@leavepulse/ui" },
  { dir: join(root, "src/editor"), module: "@leavepulse/ui/editor" },
]
const checker = createChecker(join(root, "tsconfig.build.json"), {
  forceUseTs: true,
  printer: { newLine: 1 },
  noDeclarations: true,
})

// The union's string members, when the prop is nothing but string literals
// (and undefined): those become the playground's select options.
function choices(type, source) {
  // A named union (ActionFanCorner) is spelt out where the component declares it.
  const parts = type
    .split("|")
    .map((t) => t.trim())
    .flatMap((t) => {
      if (!/^[A-Z]\w*$/.test(t)) return [t]
      const alias = source.match(new RegExp(`type\\s+${t}\\s*=\\s*([^\\n]+)`))
      return alias ? alias[1].split("|").map((a) => a.trim()) : [t]
    })
    .filter((t) => t !== "undefined")
  if (!parts.length || !parts.every((t) => /^"[^"]*"$/.test(t))) return undefined
  return parts.map((t) => t.slice(1, -1))
}

const out = {}
const files = sources.flatMap(({ dir, module }) => readdirSync(dir).filter((f) => /^Lp.*\.vue$/.test(f)).map((file) => ({ dir, module, file })))
for (const { dir, module, file } of files.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
  const name = file.replace(/\.vue$/, "")
  const source = readFileSync(join(dir, file), "utf8")
  let meta
  try {
    meta = checker.getComponentMeta(join(dir, file))
  } catch (error) {
    console.warn(`skipped ${name}: ${error.message}`)
    continue
  }
  out[name] = {
    ...(module === "@leavepulse/ui" ? {} : { module }),
    props: meta.props
      .filter((p) => !p.global)
      .map((p) => ({
        name: p.name,
        type: p.type,
        required: p.required,
        default: p.default,
        description: p.description || undefined,
        choices: choices(p.type, source),
      })),
    events: meta.events.map((e) => ({ name: e.name, type: e.type, description: e.description || undefined })),
    slots: meta.slots.map((s) => ({ name: s.name, type: s.type, description: s.description || undefined })),
    // The parts its `ui` prop restyles, and the key the app-wide config uses for them.
    ui: uiOf(source) ?? undefined,
  }
}

const target = join(root, "preview/playground/meta.json")
writeFileSync(target, JSON.stringify(out, null, 1) + "\n")
console.log(`wrote ${Object.keys(out).length} components to ${target}`)
