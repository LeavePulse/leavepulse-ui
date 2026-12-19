import type { ComputedRef, InjectionKey } from "vue"

/** What an LpObjectRowGroup hands the rows inside it: which one is picked, and how to pick. */
export interface ObjectRowGroupContext {
  value: ComputedRef<string | undefined>
  disabled: ComputedRef<boolean>
  /** The row that holds the group's one Tab stop: the picked one, else the first that can be picked. */
  tabStop: ComputedRef<string | undefined>
  register: (option: string, el: () => HTMLElement | null, disabled: () => boolean) => () => void
  pick: (option: string) => void
}

export const OBJECT_ROW_GROUP: InjectionKey<ObjectRowGroupContext> = Symbol("lp-object-row-group")

/** The next row to move to from `from` by `step` (1 down, -1 up), skipping disabled ones and wrapping round. */
export function nextOption(options: readonly { option: string; disabled: boolean }[], from: string | undefined, step: 1 | -1): string | undefined {
  const open = options.filter((o) => !o.disabled)
  if (!open.length) return undefined
  const at = open.findIndex((o) => o.option === from)
  if (at < 0) return (step > 0 ? open[0] : open[open.length - 1])!.option
  return open[(at + step + open.length) % open.length]!.option
}
