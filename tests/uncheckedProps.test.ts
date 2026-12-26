import { expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"
import { compileScript, parse, registerTS } from "vue/compiler-sfc"

const ROOT = "src/components"
registerTS(() => ts)

/*
 * The library is built for production, where a type Vue's compiler cannot name
 * (RegExp, HTMLElement) beside a boolean leaves the prop declared as the
 * boolean alone, with nothing telling Vue to skip the check: a consumer's dev
 * build then warns about a right value. Such a prop is typed `Unchecked<...>`.
 */
test("no prop is declared narrower than its type", () => {
  const narrowed: string[] = []
  for (const file of readdirSync(ROOT).filter((name) => name.endsWith(".vue"))) {
    const filename = join(process.cwd(), ROOT, file)
    const { descriptor } = parse(readFileSync(filename, "utf8"), { filename })
    if (!descriptor.scriptSetup) continue
    const checked = (code: string) => new Map([...code.matchAll(/^\s*(\w+): \{ (type: [^{}]*)\}/gm)].map((m) => [m[1]!, m[2]!]))
    const dev = checked(compileScript(descriptor, { id: file }).content)
    if (![...dev.values()].some((type) => type.includes("skipCheck: true"))) continue
    const built = checked(compileScript(descriptor, { id: file, isProd: true }).content)
    for (const [name, type] of dev) {
      if (!type.includes("skipCheck: true") || !built.has(name)) continue
      const shipped = built.get(name)!.match(/type: (\[[^\]]*\]|\w+)/)![1]!
      if (/^\[(String|Number|Object), |^\[Boolean, Function\]$/.test(shipped)) continue
      narrowed.push(`${file} ${name}: ${shipped}`)
    }
  }
  expect(narrowed).toEqual([])
}, 60_000)
