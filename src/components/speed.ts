import type { ContextMenuItemDef } from "./LpContextMenu.vue"

/* Playback speed, for both players: the menu and the step to the next one. */
const near = (a: number, b: number) => Math.abs(a - b) < 0.005

export const speedItems = (rates: readonly number[], rate: number, normal: string, set: (rate: number) => void): ContextMenuItemDef[] =>
  rates.map((one) => ({ label: one === 1 ? normal : `${one}×`, selected: near(one, rate), onSelect: () => set(one) }))

/** The next speed up or down, or undefined at the end. */
export function nextSpeed(rates: readonly number[], rate: number, direction: 1 | -1): number | undefined {
  const further = rates.filter((one) => !near(one, rate) && Math.sign(one - rate) === direction)
  return further.length ? (direction > 0 ? Math.min : Math.max)(...further) : undefined
}
