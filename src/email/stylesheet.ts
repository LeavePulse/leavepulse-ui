import { compile, optimize } from "@tailwindcss/node"
import { readFileSync, statSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, isAbsolute, resolve } from "node:path"
import { parseSheet, type StyleSheet } from "./cascade"
import { Lru } from "./lru"

interface Compiled {
  stamp: number
  build: (words: string[]) => string
  words: Set<string>
  sheet: StyleSheet | null
}
const compiled = new Lru<string, Promise<Compiled>>(8)
const kitCss = () => createRequire(import.meta.url).resolve("@leavepulse/ui/css")

const isSource = (css: string) => /[{;]/.test(css)
/** `css` is a path to your Tailwind stylesheet or its text; the kit's own styles when left out. */
export async function styleSheet(html: string, css: string | undefined): Promise<StyleSheet> {
  const file = css && !isSource(css) ? (isAbsolute(css) ? css : resolve(css)) : null
  const stamp = file ? statSync(file).mtimeMs : 0
  const key = file ?? css ?? ""
  let entry = compiled.get(key)
  let made = entry ? await entry : null
  if (!entry || made?.stamp !== stamp) {
    entry = open(file, css, stamp)
    compiled.set(key, entry)
    made = await entry
  }
  const words = [...html.matchAll(/ class="([^"]*)"/g)].flatMap((m) => m[1]!.replaceAll("&amp;", "&").replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&quot;", '"').replaceAll("&#39;", "'").split(/\s+/))
  const fresh = words.filter((w) => w && !made!.words.has(w))
  if (fresh.length || !made!.sheet) {
    for (const w of fresh) made!.words.add(w)
    made!.sheet = parseSheet(optimize(made!.build([...made!.words])).code)
  }
  return made!.sheet!
}
async function open(file: string | null, css: string | undefined, stamp: number): Promise<Compiled> {
  const source = file ? readFileSync(file, "utf8") : (css ?? `@import "tailwindcss"; @import ${JSON.stringify(kitCss())};`)
  const made = await compile(source, { base: file ? dirname(file) : process.cwd(), onDependency: () => {} })
  return { stamp, build: (words) => made.build(words), words: new Set(), sheet: null }
}
