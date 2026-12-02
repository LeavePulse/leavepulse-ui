import { computed, toRaw } from "vue"
import { cloneRaw } from "./clone"

export type RepeaterItemKey<T> = keyof T | ((item: T) => string | number)

/** Keys live beside the model: unsaved rows need identity without adding fields to a DTO. */
export function useRepeater<T extends object>(options: {
  value: () => T[]
  set: (items: T[]) => void
  createItem: () => T
  itemKey: () => RepeaterItemKey<T> | undefined
  disabled: () => boolean
}) {
  const keys = new WeakMap<object, string>()
  let sequence = 0

  function keyFor(item: T): string {
    const key = options.itemKey()
    const explicit = typeof key === "function" ? key(item) : key === undefined ? undefined : item[key]
    if (explicit !== undefined && explicit !== null) return `item:${typeof explicit}:${String(explicit)}`
    const raw = toRaw(item)
    if (!keys.has(raw)) keys.set(raw, `local:${sequence++}`)
    return keys.get(raw)!
  }

  const rows = computed(() => options.value().map((item) => ({ item, key: keyFor(item) })))

  function add() {
    if (!options.disabled()) options.set([...options.value(), options.createItem()])
  }

  function remove(index: number) {
    if (options.disabled() || index < 0 || index >= options.value().length) return
    options.set(options.value().filter((_, i) => i !== index))
  }

  function update(index: number, item: T) {
    const previous = options.value()[index]
    if (options.disabled() || previous === undefined) return
    keys.set(toRaw(item), keyFor(previous))
    options.set(options.value().map((value, i) => i === index ? item : value))
  }

  /** Moves the item at `from` to `to`, keeping its key (and so its row and focus). */
  function move(from: number, to: number) {
    const items = options.value()
    if (options.disabled() || from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return
    const next = [...items]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item!)
    options.set(next)
  }

  /** Puts `copy` (a copy of the item at `index`, made by the caller) right after it, under a key of its own. */
  function duplicate(index: number, copy: T) {
    const items = options.value()
    if (options.disabled() || index < 0 || index >= items.length) return
    options.set([...items.slice(0, index + 1), copy, ...items.slice(index + 1)])
  }

  return { rows, add, remove, update, move, duplicate }
}

/**
 * A copy of a row's item for "Duplicate": a deep copy where the item allows
 * one (plain data), else a shallow one. Never the same object, which would
 * share its row key with the original.
 */
export function copyItem<T extends object>(item: T): T {
  try {
    return cloneRaw(item)
  } catch {
    return { ...toRaw(item) }
  }
}
