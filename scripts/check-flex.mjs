// What docs/flex.md promises, on the built package: run after `vite build`.
//
// 1. No component that has the app's classes in hand (`ui`, a merged `class`)
//    puts one together with Vue's own `normalizeClass`: a class bound past `partClass` lets a state's class beat the app's `ui`.
// 2. Every component is wrapped (`kitComponent`), so the app's defaults and
//    the marks on its `ui` reach it.
// 3. The class merge knows every token of tokens.css that makes a utility
//    (rounded-*, ease-*, shadow-*, z-*): one it does not know is kept beside
//    the app's, and the stylesheet's order decides.
// 4. No rule of a component stands outside a layer: it would beat every
//    utility, and with it anything an app says in `ui`. The classes of a
//    transition do, and the few rules listed below.
// 5. A component with classes to settle gets `joinRoot` where Vue puts the
//    class on the root for it: appended, it would leave the choice to the stylesheet.
// 6. `data-part="root"` comes before the attributes handed on, so an owner that names
//    the part it gives a component is not overwritten.
import { readFileSync, readdirSync } from "node:fs"
import { basename, join } from "node:path"
import postcss from "postcss"

const problems = []
const dist = "dist"
const files = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith(".js")).map((file) => join(dist, file))
let components = 0
for (const file of files) {
  const code = readFileSync(file, "utf8")
  const fromVue = [...code.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']vue["']/g)].map((m) => m[1]).join()
  if (/\bnormalizeClass\b/.test(fromVue) && /useUi|mergeClass|MergedClass|\.ui\b/.test(code) && !/useMergedClass/.test(basename(file))) problems.push(`${file}: merges a class with Vue's normalizeClass, not partClass (scripts/kitSfc.ts)`)
  if (/\bkitComponent\b/.test(code) && !/useMergedClass|\/kitComponent/.test(file)) {
    const settles = !/import\s*\{[^}]*\b(?:partClass|partProps)\b/.test(code) || /inheritAttrs: false/.test(code) || /\bjoinRoot\b/.test(code)
    if (!settles) problems.push(`${file}: the class Vue adds to its root is not settled against the root's own (scripts/kitSfc.ts, joinRoot)`)
    if (/(?:\$attrs|\b(?:rest|attrs)\b[\w.()]*), \{[^{}]*"data-part": "root"/.test(code)) problems.push(`${file}: \`data-part\` after the attributes handed on (scripts/kitSfc.ts, ownerNamesPart)`)
  }
  if (!/^Lp[A-Z]\w*\.vue\.js$/.test(basename(file)) || !/\bdefineComponent\b/.test(code)) continue
  components++
  if (!/kitComponent/.test(code)) problems.push(`${file}: not wrapped in kitComponent (scripts/kitSfc.ts)`)
}
if (!components) problems.push("no component found in dist: run `vite build --config vite.lib.config.ts` first")

const MOMENT = /-(?:enter|leave|appear)(?:-|\b)|-move\b/
/* Rules that stand over utilities on purpose, each marked "over utilities" in its source. */
const OVER = new Set([".lp-cmd-dialog", ".lp-line-value > [data-lp-line-fact]", ".lp-rich-doc .lp-attachment-ghost > *", ".lp-tip-glide"])
const outside = (node) =>
  node.type === "rule" ? (MOMENT.test(node.selector) || OVER.has(node.selector.replace(/\[data-(?:v-\w+|state=[^\]]+)\]/g, "").split(",")[0]) ? [] : [node.selector])
  : node.type !== "atrule" || /^(layer|property|font-face|.*keyframes)$/.test(node.name) ? []
  : (node.nodes ?? []).flatMap(outside)
for (const file of readdirSync(dist, { recursive: true }).filter((name) => name.endsWith(".css")))
  for (const selector of postcss.parse(readFileSync(join(dist, file), "utf8")).nodes.flatMap(outside))
    problems.push(`${file}: \`${selector}\` outside a layer (scripts/kitSfc.ts, layered)`)

const { mergeClass } = await import(join(process.cwd(), dist, "composables/useMergedClass.js"))
const css = readFileSync("src/tokens/tokens.css", "utf8")
const UTILITY = { radius: ["rounded", "none"], ease: ["ease", "linear"], shadow: ["shadow", "none"], z: ["z", "10"] }
let tokens = 0
for (const [, family, name] of new Set([...css.matchAll(/^\s*--(radius|ease|shadow|z)-([a-z-]+):/gm)].map((m) => m[0].trim())).values().map((line) => /--(\w+)-([a-z-]+):/.exec(line))) {
  tokens++
  const [prefix, other] = UTILITY[family]
  if (mergeClass(`${prefix}-${name}`, `${prefix}-${other}`) !== `${prefix}-${other}`)
    problems.push(`tokens.css: the class merge does not know \`${prefix}-${name}\` (kitMerge in src/composables/useMergedClass.ts)`)
}

if (problems.length) {
  console.error(problems.join("\n"))
  process.exit(1)
}
console.log(`check-flex: ${components} components, ${tokens} tokens`)
