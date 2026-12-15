// A component's `ui` parts, read from its source: the names in its
// `XxxPart` union and the key it takes in `lpConfig({ ui })`. Shared by
// check-parts (every component has them) and gen-preview-meta (the docs list them).
import { existsSync, readFileSync } from "node:fs"

const DIR = "src/components"

/* The part names: an inline union, or a `type XPart = "a" | "b"` in this file or one it imports from. */
export function partsOf(expr, source) {
  const literal = (s) => [...s.matchAll(/"([\w-]+)"/g)].map((m) => m[1])
  if (expr.includes('"')) return literal(expr)
  const local = new RegExp(`type\\s+${expr}\\s*=([^\\n]*(?:\\n\\s*\\|[^\\n]+)*)`).exec(source)
  if (local) return literal(local[1])
  const from = new RegExp(`import[^;]*\\b${expr}\\b[^;]*?from\\s+"\\./([\\w./]+)"`).exec(source)
  if (from) {
    for (const ext of ["", ".ts", ".vue"]) {
      const path = `${DIR}/${from[1]}${ext}`
      if (existsSync(path)) return partsOf(expr, readFileSync(path, "utf8"))
    }
  }
  return null
}

/** `{ key, parts }` for a component source with a `ui` prop, else null. */
export function uiOf(source) {
  const prop = source.match(/\bui\?:\s*UiOverrides<\s*([^>]+?)\s*>/)
  if (!prop) return null
  const parts = partsOf(prop[1], source)
  const key = source.match(/useUi(?:<[^>]*>)?\(\s*"(\w+)"/)?.[1]
  return parts ? { key, parts } : null
}
