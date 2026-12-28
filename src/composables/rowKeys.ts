/**
 * Up, Down, Home and End from row to row of a list: the row a key leads to, or
 * null when it is not such a key, a modifier is held, or there is nowhere to
 * go. What a row holds (a field, a slider) keeps its own arrows.
 */
export function rowStep(event: KeyboardEvent, index: number, last: number): number | null {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null
  const to = ({ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: last } as Record<string, number>)[event.key]
  if (to === undefined || (event.target as Element).matches("input, textarea, [role=slider]")) return null
  event.preventDefault()
  event.stopPropagation()
  return to >= 0 && to <= last ? to : null
}
