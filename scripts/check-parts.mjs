// Every component's insides can be restyled: it takes a `ui` prop naming its
// parts (see src/composables/useUi.ts), and each part named there is marked
// `data-part` in its template so plain CSS reaches it too. A component that
// draws nothing of its own says so with `/* lp-ui: none — reason */`.
//
// Fails on a component with neither, and on a part the type names that the
// component never applies, so a new component cannot ship without a way in.
// A part handed to a child only as a class (a child that sets its own
// `data-part`) is reported as a note, not a failure.
import { readdirSync, readFileSync, existsSync } from "node:fs"
import { partsOf } from "./uiParts.mjs"

const DIR = "src/components"

function internalChildren(source, seen) {
  // A child loaded lazily (`import("./X.vue")`) draws the parts all the same.
  for (const m of source.matchAll(/import\s+\w+(?:,\s*\{[^}]*\})?\s+from\s+"\.\/([A-Z]\w+)\.vue"|import\("\.\/([A-Z]\w+)\.vue"\)/g)) {
    const path = `${DIR}/${m[1] ?? m[2]}.vue`
    if (seen.has(path) || /\/Lp/.test(path) || !existsSync(path)) continue
    seen.add(path)
    internalChildren(readFileSync(path, "utf8"), seen)
  }
  return [...seen]
}
const problems = []
const notes = []
let withUi = 0
let none = 0

for (const file of readdirSync(DIR).filter((f) => /^Lp.*\.vue$/.test(f))) {
  const source = readFileSync(`${DIR}/${file}`, "utf8")
  const name = file.slice(0, -4)
  if (/\/\*\s*lp-ui:\s*none\b/.test(source)) {
    none++
    continue
  }
  const prop = source.match(/\bui\?:\s*UiOverrides<\s*([^>]+?)\s*>/)
  if (!prop) {
    problems.push(`${name}: no \`ui\` prop and no \`/* lp-ui: none — reason */\` marker`)
    continue
  }
  withUi++
  const parts = partsOf(prop[1], source)
  if (!parts) {
    problems.push(`${name}: cannot read the parts of \`${prop[1]}\``)
    continue
  }
  // The marker may sit in this file or in an internal child it hands the class
  // to, or that child's own internal child (FileChips draws each FileChip).
  const children = internalChildren(source, new Set())
  const text = [source, ...children.map((path) => readFileSync(path, "utf8"))].join("\n")
  // The root is found by the component's own `data-lp-*` marker; the rest by `data-part`.
  // A component that hands its whole `ui` on to a child (the sidebar to its nav) applies it there.
  const forwardsWhole = /\bui:\s*props\.ui\b|:ui="(?:props\.)?ui"/.test(text)
  for (const part of parts) {
    const applied =
      forwardsWhole ||
      new RegExp(`\\b\\w*(?:ui|Ui)(?:\\.value)?\\??\\.${part}\\b`).test(text) ||
      new RegExp(`\\{[^}]*\\b${part}\\b[^}]*\\}\\s*=\\s*\\w*(?:ui|Ui)\\b`).test(text)
    if (!applied) problems.push(`${name}: part \`${part}\` is named but never applied`)
    if (part === "root") continue
    const names = [part, part.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)]
    const marked = names.some(
      (n) =>
        new RegExp(`data-part="${n}"`).test(text) ||
        new RegExp(`:data-part="[^"]*'${n}'`).test(text) ||
        new RegExp(`"data-part":\\s*"${n}"`).test(text) ||
        new RegExp(`\\bpart(?:=|:\\s*)["']${n}["']`).test(text),
    )
    if (!marked) notes.push(`${name}.${part}`)
  }
}


if (problems.length) {
  console.error(`check-parts: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`)
  process.exit(1)
}
console.log(`check-parts: ${withUi} components take \`ui\`, ${none} draw nothing of their own`)
if (notes.length) console.log(`  styled by class only (no data-part of their own): ${notes.join(", ")}`)
