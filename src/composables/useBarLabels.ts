import { nextTick, onMounted, shallowRef, watch } from "vue"
import { nodeWindow } from "./realm"
import { textGrowth } from "./textGrowth"
import { useResizeObserver } from "./useResizeObserver"

/*
 * The labels of a bottom bar (LpBottomNav, LpTabs' "bottom") under a larger
 * system font. The columns do not grow with the text, so a label that fits as
 * the bar is drawn was cut to "Stati\u2026" for exactly the people who need it
 * whole. All labels give back as much of the growth as the longest one needs,
 * never past the usual size; where even that is too wide, the bar shows its
 * icons alone and the labels stay the tabs' names. Text at its usual size is
 * left as it is.
 */
export interface BarLabels {
  scale: number
  iconsOnly: boolean
}
/** What a bar's labels measure as the kit draws them: they never shrink below it. */
const USUAL_PX = 11
const PLAIN: BarLabels = { scale: 1, iconsOnly: false }

export function useBarLabels(
  bar: () => HTMLElement | null | undefined,
  options: {
    /** What the labels are made of: measured again when it changes. */
    content: () => unknown
    enabled?: () => boolean
    /** One label open at a time, beside its icon (the expanding bar). */
    expand?: () => boolean
  },
) {
  const labels = shallowRef<BarLabels>(PLAIN)

  function measure() {
    const el = bar()
    if (!el) return
    const next = options.enabled?.() === false ? PLAIN : fit(el)
    // Widths come back whole: a step this small is their rounding, not a change.
    if (next.iconsOnly !== labels.value.iconsOnly || Math.abs(next.scale - labels.value.scale) > 0.015 || (next.scale === 1) !== (labels.value.scale === 1)) labels.value = next
  }

  function fit(el: HTMLElement): BarLabels {
    const growth = textGrowth(el)
    if (growth === 1) return PLAIN
    const view = nodeWindow(el)
    const inner = (node: HTMLElement) => {
      const style = view.getComputedStyle(node)
      return node.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0)
    }
    const items = [...el.querySelectorAll<HTMLElement>("[data-pill-key]")]
    const icons = items.map((item) => item.querySelector<HTMLElement>(":scope > [data-part=icon]"))
    // Folded, a tab of the expanding bar is its padding and its icon.
    const folded = items.reduce((sum, item, at) => sum + item.clientWidth - inner(item) + (icons[at]?.offsetWidth ?? 0), 0)
    // The gap before an open label, which is no part of its text.
    const lead = options.expand?.() ? 0.375 * 16 * growth : 0
    let needed = 1
    let least = 1
    for (const item of items) {
      const label = item.querySelector<HTMLElement>(":scope > [data-part=label]")
      if (!label) continue
      const drawn = Number.parseFloat(label.style.fontSize) || 1
      const text = label.querySelector<HTMLElement>(":scope > span > span") ?? label
      const padding = Number.parseFloat(view.getComputedStyle(text).paddingInlineStart) || 0
      const full = (Math.max(text.scrollWidth, text.offsetWidth) - padding) / drawn
      const room = (options.expand?.() ? inner(el) - folded : inner(item)) - lead
      const size = Number.parseFloat(view.getComputedStyle(item).fontSize) || USUAL_PX
      least = Math.min(least, Math.max(1 / growth, Math.min(1, USUAL_PX / size)))
      if (full > room) needed = Math.min(needed, Math.floor(((room - 1) / full) * 100) / 100)
    }
    if (needed >= least) return { scale: needed, iconsOnly: false }
    return { scale: least, iconsOnly: icons.every(Boolean) }
  }

  onMounted(() => {
    measure()
    const el = bar()
    if (el) void nodeWindow(el).document.fonts?.ready.then(measure)
  })
  watch(options.content, () => void nextTick(measure))
  useResizeObserver(bar, measure)
  return labels
}
