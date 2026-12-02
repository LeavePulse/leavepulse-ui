// A letter or digit key is matched through matchesCombo (a component's own
// keydown handler) or useHotkeys (a registered shortcut), both in
// src/composables/useHotkeys.ts, never compared by hand.
//
// By hand it breaks on any layout that does not print Latin letters: on a
// Russian one Ctrl+Z arrives as key "я" with code "KeyZ", so `event.key === "z"`
// never fires there, and each component fixed it (or did not) its own way.
// matchesCombo("Ctrl+Z") parses and matches the way useHotkeys does: Cmd counts
// as Ctrl, a letter or digit matches by its place, Shift is free on a symbol.
//
// Fails on, in src/components and src/composables (useHotkeys.ts aside):
//   `.key === "x"`, `key !== "1"`, `.key.toLowerCase() === "x"`,
//   `["x", ...].includes(…key…)`, `.code === "KeyX"` / `"Digit1"`,
//   and `case "x":` inside a `switch (…key…)`.
// Navigation keys (Arrow*, Home, Enter, Escape, " ", …) stay in components'
// own switches: they are the same on every layout.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOTS = ["src/components", "src/composables"]
const EXEMPT = new Set(["src/composables/useHotkeys.ts"])

const ONE = `["'][A-Za-z0-9]["']`
const LINE_PATTERNS = [
  new RegExp(`\\bkey(?:\\.to(?:Lower|Upper)Case\\(\\))?\\s*[!=]==?\\s*${ONE}`),
  new RegExp(`${ONE}\\s*[!=]==?\\s*[\\w.]*\\bkey\\b`),
  new RegExp(`\\[[^\\]]*${ONE}[^\\]]*\\]\\.includes\\([^)]*\\bkey\\b`),
  /\.code\s*[!=]==?\s*["'](?:Key[A-Z]|Digit\d)["']/,
]

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}

/* Comments blanked out (line breaks kept, so line numbers still hold). */
function code(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|\s)\/\/.*$/gm, "$1")
}

/* The body of each `switch (…key…)`, as [start offset, end offset]. */
function keySwitches(text) {
  const out = []
  for (const m of text.matchAll(/\bswitch\s*\(([^)]*)\)\s*\{/g)) {
    if (!/\bkey\b/i.test(m[1])) continue
    let depth = 1
    let i = m.index + m[0].length
    for (; i < text.length && depth; i++) {
      if (text[i] === "{") depth++
      else if (text[i] === "}") depth--
    }
    out.push([m.index + m[0].length, i])
  }
  return out
}

const problems = []
let scanned = 0
for (const root of ROOTS) {
  for (const path of files(root)) {
    if (EXEMPT.has(path)) continue
    scanned++
    const text = code(readFileSync(path, "utf8"))
    const lineAt = (offset) => text.slice(0, offset).split("\n").length
    const lines = text.split("\n")
    lines.forEach((line, i) => {
      if (LINE_PATTERNS.some((re) => re.test(line))) problems.push(`${path}:${i + 1}: ${line.trim()}`)
    })
    for (const [start, end] of keySwitches(text)) {
      const body = text.slice(start, end)
      for (const m of body.matchAll(new RegExp(`\\bcase\\s+${ONE}\\s*:`, "g"))) {
        const n = lineAt(start + m.index)
        problems.push(`${path}:${n}: ${lines[n - 1].trim()}`)
      }
    }
  }
}

if (problems.length) {
  console.error(
    `check-keys: ${problems.length} letter or digit key(s) compared by hand\n  ${problems.join("\n  ")}\n\n`
      + "Match them with matchesCombo(event, \"Ctrl+Z\") (or [\"Ctrl+Y\", \"Ctrl+Shift+Z\"]) from\n"
      + "src/composables/useHotkeys.ts, or bind them with useHotkeys: a hand comparison misses the\n"
      + "key on a non-Latin layout (Ctrl+Z arrives as \"я\" on a Russian one) and treats Cmd, Shift\n"
      + "and Alt its own way.",
  )
  process.exit(1)
}
console.log(`check-keys: ${scanned} files, no letter or digit key compared by hand`)
