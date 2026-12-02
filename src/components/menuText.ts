import type { ContextMenuItemDef } from "./LpContextMenu.vue"

/*
 * The plain half of the menu helpers: joining menus and putting values into
 * words for the clipboard. No clipboard, toast or labels here, so a light
 * component that builds its menu lazily (useMenuHost) can import these
 * without pulling the rest of menuItems.ts into its bundle.
 */

/**
 * Groups of items as one menu, a separator between each two non-empty ones:
 * a component's own items, then the app's `menuItems`. An item that already
 * draws its own separator keeps it.
 */
export function joinMenus(...groups: (readonly ContextMenuItemDef[] | null | undefined | false)[]): ContextMenuItemDef[] {
  const out: ContextMenuItemDef[] = []
  for (const group of groups) {
    if (!group || !group.length) continue
    const [first, ...rest] = group
    out.push(out.length && !first!.separatorBefore ? { ...first!, separatorBefore: true } : first!, ...rest)
  }
  return out
}

/**
 * A value as one line of text the way it reads: nothing is "", a date its ISO
 * form, an object its JSON. For a cell or a reading put on the clipboard.
 */
export function plainText(value: unknown): string {
  if (value == null) return ""
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString()
  if (typeof value === "object") return jsonText(value, 0)
  return String(value)
}

/** Cells as one tab-separated line: a tab or line break inside a cell becomes a space, so a spreadsheet pastes one row. */
export function tsvLine(cells: readonly unknown[]): string {
  return cells.map((cell) => plainText(cell).replace(/[\t\r\n]+/g, " ")).join("\t")
}

/** A value as JSON, indented, and never throwing: a cycle or a BigInt is written as text, not lost to an error. */
export function jsonText(value: unknown, indent = 2): string {
  const seen = new WeakSet<object>()
  try {
    return JSON.stringify(
      value,
      (_key, v: unknown) => {
        if (typeof v === "bigint") return v.toString()
        if (v && typeof v === "object") {
          if (seen.has(v)) return "[Circular]"
          seen.add(v)
        }
        return v
      },
      indent || undefined,
    ) ?? ""
  } catch {
    return String(value)
  }
}

/** A label with `{name}` placeholders filled: "Copy line {line}" → "Copy line 12". */
export function fillLabel(label: string, values: Record<string, string | number>): string {
  return label.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all))
}
