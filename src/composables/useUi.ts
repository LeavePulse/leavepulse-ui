import { computed, type ComputedRef } from "vue"
import { useLook } from "../looks/look"
import { useLpConfig } from "./useLpConfig"
import { mergeClass } from "./useMergedClass"

/*
 * The classes of a component's parts, which an app can change without forking
 * the component: the header of a modal, the rows of a table, a toast.
 *
 * A component names its parts and gives each its own classes; the app adds
 * its own on top, at three levels, each winning over the one before where the
 * two describe the same thing (tailwind-merge, so `p-3` replaces `p-5` while
 * `border-b` is simply added):
 *
 *   1. the look        look.ui.modal.header          a drawing style, kit-wide
 *   2. the config      lpConfig({ ui: { modal: { header: "…" } } })   the app's own defaults
 *   3. the instance    <LpModal :ui="{ header: '…' }" />              this one
 *
 * Every part also carries `data-part="header"` (and the component its own
 * `data-lp-*` marker), so plain CSS reaches it too:
 *
 *   [data-lp-modal] [data-part="header"] { border-bottom: 1px solid … }
 *
 * The consumer's `class` still goes on the root and wins over all of it, as it
 * always has: `ui.root` is for the app's defaults, `class` for this one place.
 */

/** Class overrides for a component's parts, by part name. */
export type UiOverrides<Part extends string> = Partial<Record<Part, string>>

/** App- or look-wide part overrides: `{ modal: { header: "…" }, table: { row: "…" } }`. */
export type UiParts = Partial<Record<string, Partial<Record<string, string>>>>

/**
 * The final classes of every part of a component.
 *
 * ```ts
 * const ui = useUi("modal", () => ({ panel: "rounded-card p-0", header: "p-5 pb-3" }), () => props.ui)
 * ```
 * ```vue
 * <header :class="ui.header" data-part="header">
 * ```
 */
export function useUi<Part extends string>(
  /** The component's key in the config: its name without Lp, camel-cased ("modal", "commandPalette"). */
  component: string,
  /** The component's own classes per part; a getter when they depend on props. */
  own: () => Record<Part, string>,
  /** The instance's `ui` prop. */
  instance: () => UiOverrides<Part> | undefined,
): ComputedRef<Record<Part, string>> {
  const config = useLpConfig()
  const look = useLook()
  return computed(() => {
    const base = own()
    const fromLook = look.value.ui?.[component]
    const fromConfig = config.value.ui?.[component]
    const mine = instance()
    const out = {} as Record<Part, string>
    for (const part of Object.keys(base) as Part[]) {
      out[part] = mergeClass(base[part], fromLook?.[part], fromConfig?.[part], mine?.[part])
    }
    return out
  })
}

/**
 * What the look, the config and the instance add to a component's parts,
 * without its own classes: for a component that draws itself as another one
 * (a modal as a sheet) and hands its overrides on.
 */
export function useUiOverrides<Part extends string>(
  component: string,
  instance: () => UiOverrides<Part> | undefined,
): ComputedRef<UiOverrides<Part>> {
  const config = useLpConfig()
  const look = useLook()
  return computed(() => mergeUiConfig(mergeUiConfig(look.value.ui, config.value.ui), { [component]: instance() ?? {} })?.[component] as UiOverrides<Part>)
}

/** Merge two part-override tables, the second winning per part (a nested config refining an outer one). */
export function mergeUiConfig(outer: UiParts | undefined, inner: UiParts | undefined): UiParts | undefined {
  if (!outer) return inner
  if (!inner) return outer
  const out: UiParts = { ...outer }
  for (const [component, parts] of Object.entries(inner)) {
    const before = out[component]
    if (!before || !parts) {
      out[component] = parts ?? before
      continue
    }
    const merged: Record<string, string | undefined> = { ...before }
    for (const [part, cls] of Object.entries(parts)) merged[part] = before[part] ? mergeClass(before[part], cls) : (cls ?? "")
    out[component] = merged as Partial<Record<string, string>>
  }
  return out
}
