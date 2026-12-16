import { expect, test } from "bun:test"
import { parse } from "@vue/compiler-sfc"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

/*
 * In dev Vue keeps template comments, so a comment beside a component's single
 * root (or between the branches of a root v-if chain) makes the root a
 * fragment: a parent's ref $el is then a text node, and whatever measures or
 * observes it (LpAppShell's header actions on LpShift) silently does nothing.
 * Template notes go in the script instead.
 */
const dir = join(import.meta.dir, "../src/components")

type Node = { type: number; content?: string; props?: { type: number; name: string }[] }
const branch = (node: Node) => node.props?.some((p) => p.type === 7 && (p.name === "else" || p.name === "else-if")) ?? false

function offenders(): string[] {
  const found: string[] = []
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".vue"))) {
    const { descriptor } = parse(readFileSync(join(dir, file), "utf8"))
    const kids = (descriptor.template?.ast?.children ?? []) as Node[]
    const comments = kids.filter((node) => node.type === 3)
    const roots = kids.filter((node) => node.type !== 3 && !(node.type === 2 && !node.content?.trim()))
    const single = roots.length > 0 && roots.every((node, i) => node.type === 1 && (i === 0 || branch(node)))
    if (comments.length && single) found.push(file)
  }
  return found
}

test("no component template has a comment beside its single root", () => {
  expect(offenders()).toEqual([])
})
