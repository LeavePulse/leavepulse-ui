import { shallowRef, type ShallowRef } from "vue"
import type { ContextMenuItemDef } from "../components/LpContextMenu.vue"
import { matchesCombo } from "./useHotkeys"

/*
 * Putting rows in another order from the keyboard, for a grip on each row:
 * Space or Enter picks a row up and puts it down, the arrows, Home and End
 * move it, Escape puts it back. Alt with an arrow moves it without picking up.
 */
export interface ReorderKeysOptions {
  /** How many rows there are. */
  count: () => number
  move: (from: number, to: number) => void
  /** The row has moved in the page: give the focus back to its grip. */
  focus: (key: string) => void
  say?: (what: "grabbed" | "dropped" | "cancelled" | "moved", key: string, index: number) => void
}
export interface ReorderKeys {
  /** The row picked up, and where it was. */
  grabbed: ShallowRef<{ key: string; from: number } | null>
  onKeydown: (event: KeyboardEvent, key: string, index: number) => void
  /** Focus went elsewhere: the row is put down where it is. */
  onBlur: (key: string) => void
}

const ALT_ARROWS = ["Alt+ArrowUp", "Alt+ArrowDown"]

export function useReorderKeys(options: ReorderKeysOptions): ReorderKeys {
  const grabbed = shallowRef<{ key: string; from: number } | null>(null)
  function onKeydown(event: KeyboardEvent, key: string, index: number) {
    const last = options.count() - 1
    const held = grabbed.value?.key === key ? grabbed.value : null
    const step: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: last }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault()
      grabbed.value = held ? null : { key, from: index }
      options.say?.(held ? "dropped" : "grabbed", key, index)
    } else if (event.key === "Escape" && held) {
      event.preventDefault()
      grabbed.value = null
      options.move(index, held.from)
      options.say?.("cancelled", key, held.from)
      options.focus(key)
    } else if (event.key in step && (held || matchesCombo(event, ALT_ARROWS))) {
      event.preventDefault()
      const to = Math.max(0, Math.min(last, step[event.key]!))
      if (to === index) return
      options.move(index, to)
      options.say?.("moved", key, to)
      options.focus(key)
    }
  }
  return { grabbed, onKeydown, onBlur: (key) => void (grabbed.value?.key === key && (grabbed.value = null)) }
}

/** "Move up" and "Move down" for a row's menu, with the two ends of the list when they have a name. */
export function reorderItems(words: { up: string; down: string; top?: string; bottom?: string }, index: number, last: number, go: (to: number) => void): ContextMenuItemDef[] {
  const item = (label: string | undefined, icon: string, to: number, there: boolean): ContextMenuItemDef[] => (label ? [{ label, icon, disabled: there, onSelect: () => go(to) }] : [])
  return [
    ...item(words.top, "lucide:arrow-up-to-line", 0, index === 0),
    ...item(words.up, "lucide:arrow-up", index - 1, index === 0),
    ...item(words.down, "lucide:arrow-down", index + 1, index === last),
    ...item(words.bottom, "lucide:arrow-down-to-line", last, index === last),
  ]
}
