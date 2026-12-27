// What docs/flex.md promises, on the built package: run after `vite build`.
//
// 1. No component that has the app's classes in hand (`ui`, a merged `class`)
//    puts one together with Vue's own `normalizeClass`: a class bound past `partClass` lets a state's class beat the app's `ui`.
// 2. Every component is wrapped (`kitComponent`), so the app's defaults and
//    the marks on its `ui` reach it.
// 3. The class merge knows every token of tokens.css that makes a utility
//    (rounded-*, ease-*, shadow-*, z-*): one it does not know is kept beside
//    the app's, and the stylesheet's order decides.
import { readFileSync, readdirSync } from "node:fs"
import { basename, join } from "node:path"

const problems = []
const dist = "dist"
const files = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith(".js")).map((file) => join(dist, file))
let components = 0
for (const file of files) {
  const code = readFileSync(file, "utf8")
  const fromVue = [...code.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']vue["']/g)].map((m) => m[1]).join()
  if (/\bnormalizeClass\b/.test(fromVue) && /useUi|mergeClass|MergedClass|\.ui\b/.test(code) && !/useMergedClass/.test(basename(file))) problems.push(`${file}: merges a class with Vue's normalizeClass, not partClass (scripts/kitSfc.ts)`)
  if (!/^Lp[A-Z]\w*\.vue\.js$/.test(basename(file)) || !/\bdefineComponent\b/.test(code)) continue
  components++
  if (!/kitComponent/.test(code)) problems.push(`${file}: not wrapped in kitComponent (scripts/kitSfc.ts)`)
}
if (!components) problems.push("no component found in dist: run `vite build --config vite.lib.config.ts` first")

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
