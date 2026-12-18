import { expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOTS = ["src"]

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : entry.name.endsWith(".vue") ? [join(dir, entry.name)] : [],
  )
}

/** The `{ ... }` that starts at `open`, by bracket count. */
function block(source: string, open: number): string {
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++
    else if (source[i] === "}" && --depth === 0) return source.slice(open, i + 1)
  }
  return ""
}

/**
 * Boolean props this component reads for being unset (`??`, `== null`,
 * `=== undefined`) without `undefined` among its defaults. Vue turns an absent
 * prop whose type includes Boolean into `false`, so such a read never sees
 * the prop missing: `props.handle ?? isSheet` never showed the sheet's handle.
 */
function unsetBooleans(source: string): string[] {
  const start = source.indexOf("defineProps<{")
  if (start < 0) return []
  const types = block(source, source.indexOf("{", start))
  const booleans = [...types.matchAll(/^\s{4}(\w+)\?:\s*([^\n]+)/gm)].filter((m) => !m[2]!.includes("=>") && /\bboolean\b/.test(m[2]!)).map((m) => m[1]!)
  const after = source.slice(start + types.length)
  const defaultsAt = after.search(/^\s*\}>\(\),\s*\{/m) >= 0 && source.includes("withDefaults(") ? after.indexOf("{", after.indexOf("}>(),")) : -1
  const defaults = defaultsAt >= 0 ? block(after, defaultsAt) : ""
  const undefinedByDefault = (name: string) => new RegExp(`\\b${name}:\\s*(undefined|void 0)`).test(defaults)
  return booleans.filter((name) => {
    const unsetRead = new RegExp(`props\\.${name}\\s*(\\?\\?|==\\s*null|!=\\s*null|===\\s*undefined|!==\\s*undefined)`)
    return unsetRead.test(source) && !undefinedByDefault(name)
  })
}

test("a boolean prop read for being unset has undefined as its default", () => {
  const found = ROOTS.flatMap((root) => files(root)).flatMap((file) => unsetBooleans(readFileSync(file, "utf8")).map((name) => `${file}: ${name}`))
  expect(found).toEqual([])
})

test("the check finds a boolean read with ?? and no default, and passes one with undefined", () => {
  const props = (defaults: string) => `const props = withDefaults(\n  defineProps<{\n    handle?: boolean\n  }>(),\n  { ${defaults} },\n)\nconst shown = props.handle ?? true\n`
  expect(unsetBooleans(props(""))).toEqual(["handle"])
  expect(unsetBooleans(props("handle: undefined"))).toEqual([])
})
