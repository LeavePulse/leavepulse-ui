import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { optionMatches } from "./options"

/**
 * The rows of a searched menu: those whose label or `keywords` answer every
 * word typed, as the kit's other searching controls match. Separators fall
 * away while searching, since the groups they part are broken up.
 */
export function searchItems(items: readonly ContextMenuItemDef[], query: string): ContextMenuItemDef[] {
  if (!query.trim()) return [...items]
  return items
    .filter((item) => optionMatches({ label: item.label, keywords: item.keywords }, query))
    .map((item) => (item.separatorBefore ? { ...item, separatorBefore: false } : item))
}
