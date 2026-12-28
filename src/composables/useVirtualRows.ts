import { computed, nextTick, onScopeDispose, ref, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from "vue"
import { rowWindow, type RowWindow } from "../components/tableFeatures"
import { nodeWindow } from "./realm"
import { scrollParent } from "./scroll"
import { useResizeObserver } from "./useResizeObserver"

/*
 * Windowed rows: only the rows in view are drawn, with a spacer before and
 * after standing in for the rest, so a list of thousands costs what a screen
 * of it costs. One implementation for every list in the kit (LpTable, its list
 * layout, LpDataList, LpChecklist) and for an app's own list.
 *
 * Two ways to size the rows:
 * - `rowHeight`: every row is exactly this tall. Nothing is measured and the
 *   maths is `rowWindow`.
 * - `estimate`: rows are about this tall. Each drawn row is measured (a
 *   ResizeObserver), the height is kept by the row's key, so a row removed or
 *   reordered does not hand its height to another, and rows not yet seen count
 *   as the estimate.
 *
 * With `estimate`, the first row wholly in view is held in place: when rows
 * drawn above it turn out taller or shorter than estimated, or the rows
 * change, the view moves by as much before the frame is painted, so what the
 * person reads does not jump. It is read from the rows themselves rather than
 * worked out from the heights, so it holds whatever moved them (a label column
 * that widened, a row that rewrapped). The browser's own scroll anchoring is
 * off on `list` (`overflow-anchor: none`): Chromium would move the view a
 * second time, or chase the growing spacer, and WebKit has none, so both
 * behave alike. Rows of a fixed height never move what is in view, so nothing
 * is held for them and a scroll the page starts itself runs on undisturbed.
 *
 * The scroller is the nearest scrolling ancestor of `list` (an LpScrollArea's
 * viewport, any `overflow: auto` box, the list itself when it scrolls), or the
 * page when there is none. It is looked up again when the row count changes,
 * since a list with no rows scrolls nothing. Scroll reads are passive and
 * gathered into one per frame. Its own moves (holding the view, bringing a
 * row in) are instant, also in a `scroll-behavior: smooth` scroller such as
 * LpScrollArea's, where a smooth move would lag behind the rows.
 *
 * The caller draws `rows` (indices) between two spacers, elements of its own
 * (a `<tr>`, a `<li>`, a grid cell spanning the columns) `before` and `after`
 * px tall, left out when zero; each row carries `rowAttrs(index)`. A gap
 * between rows (flex or grid `row-gap` on `list`) is read and accounted for.
 *
 * The row holding focus stays drawn when the wheel takes it out of the window,
 * just outside it, with its height taken off the spacer: unmounted, it would
 * drop the focus to the page and the arrow keys would stop where they were.
 * `keep` keeps one more (a roving tab stop that is not focused right now).
 */

/** Row tops from row heights: `offsets[i]` is where row `i` starts, `offsets[count]` is the end. */
export function rowOffsets(heights: readonly number[], gap = 0): number[] {
  const offsets = new Array<number>(heights.length + 1)
  offsets[0] = 0
  for (let i = 0; i < heights.length; i++) offsets[i + 1] = offsets[i]! + heights[i]! + gap
  return offsets
}

/** The row at `y` from the list's top: the last row starting at or above it. */
export function rowAt(offsets: readonly number[], y: number): number {
  const count = offsets.length - 1
  if (count <= 0) return 0
  let low = 0
  let high = count - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (offsets[mid]! <= y) low = mid
    else high = mid - 1
  }
  return low
}

/** `rowWindow` for rows of different heights, given their `rowOffsets`. Spacers leave out the gap beside them. */
export function measuredWindow(scrollTop: number, viewport: number, offsets: readonly number[], overscan: number, gap = 0): RowWindow {
  const count = offsets.length - 1
  if (count <= 0) return { start: 0, end: 0, before: 0, after: 0 }
  const total = offsets[count]!
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, total - viewport))
  const start = Math.max(0, rowAt(offsets, top) - overscan)
  const bottom = top + Math.max(0, viewport)
  const last = rowAt(offsets, bottom)
  const end = Math.min(count, (last > 0 && offsets[last]! >= bottom ? last : last + 1) + overscan)
  return {
    start,
    end,
    before: start > 0 ? Math.max(0, offsets[start]! - gap) : 0,
    after: end < count ? Math.max(0, total - offsets[end]! - gap) : 0,
  }
}

export interface VirtualRowsOptions {
  /** How many rows there are. */
  count: MaybeRefOrGetter<number>
  /** How many rows the list has in all, loaded or not: rows from `count` to `total` are drawn as placeholders. Windowed only. */
  total?: MaybeRefOrGetter<number | undefined>
  /** The key of the row at an index: what a measured height is kept by. */
  key: (index: number) => string
  /** Every row is exactly this tall, in px. Turns windowing on. */
  rowHeight?: MaybeRefOrGetter<number | undefined>
  /** Rows are about this tall, in px, and are measured. Turns windowing on; `rowHeight` wins when both are given. */
  estimate?: MaybeRefOrGetter<number | undefined>
  /** Rows drawn beyond each edge of the view. Default 6. */
  overscan?: MaybeRefOrGetter<number | undefined>
  /** The element the rows and spacers are drawn in. */
  list: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** The element that scrolls, when it is not the nearest scrolling ancestor of `list`. */
  scroller?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /**
   * A row to draw even out of the window: the one holding a roving tab stop,
   * so Tab still lands on it. The row holding focus is kept without this.
   */
  keep?: MaybeRefOrGetter<number | null | undefined>
}

export interface VirtualRows {
  /** Windowing is on (a `rowHeight` or an `estimate` is given). */
  on: ComputedRef<boolean>
  /** The window and the spacers' heights; every row and no spacers when off. */
  range: ComputedRef<RowWindow>
  /**
   * The indices to draw, in order: the window, plus a kept row out of it (the
   * focused one, `keep`) just before or after it. Draw these between the
   * spacers; a kept row's height is already taken off its spacer.
   */
  rows: ComputedRef<number[]>
  /** Attributes for the drawn row at `index`: its key for measuring, and its height when fixed. */
  rowAttrs: (index: number) => { "data-lp-virtual-row": string; style?: { height: string } }
  /**
   * Scroll so the row at `index` is in view, clear of the scroller's
   * `scroll-padding-top` (a sticky header); resolves once it is drawn.
   */
  scrollToIndex: (index: number, block?: "nearest" | "start" | "center") => Promise<void>
  /** Rows the list has, loaded or not: the larger of `count` and `total`. */
  size: ComputedRef<number>
  /** The row at `index` has arrived (`index < count`); otherwise draw its placeholder. */
  isLoaded: (index: number) => boolean
  /** The unloaded rows in the window, `start` to `end` exclusive, or null when every row in it is loaded. */
  unloaded: ComputedRef<{ start: number; end: number } | null>
}

const DEFAULT_OVERSCAN = 6
const ROW_ATTR = "data-lp-virtual-row"

export function useVirtualRows(options: VirtualRowsOptions): VirtualRows {
  const fixed = computed(() => {
    const value = toValue(options.rowHeight)
    return value && value > 0 ? value : undefined
  })
  const estimate = computed(() => {
    const value = toValue(options.estimate)
    return value && value > 0 ? value : undefined
  })
  const on = computed(() => !!(fixed.value ?? estimate.value))
  const loadedCount = computed(() => Math.max(0, toValue(options.count)))
  const count = computed(() => on.value ? Math.max(loadedCount.value, toValue(options.total) ?? 0) : loadedCount.value)
  const isLoaded = (index: number) => index < loadedCount.value
  const keyAt = (index: number) => (index < loadedCount.value ? options.key(index) : `lp-unloaded-${index}`)
  const measuring = computed(() => !fixed.value && !!estimate.value)
  const overscan = computed(() => toValue(options.overscan) ?? DEFAULT_OVERSCAN)

  const scrollTop = ref(0)
  const viewport = ref(0)
  const gap = ref(0)
  const measured = ref(0)
  const heights = new Map<string, number>()

  const offsets = computed(() => {
    void measured.value
    const guess = estimate.value ?? 0
    const list: number[] = new Array(count.value)
    for (let i = 0; i < count.value; i++) list[i] = heights.get(keyAt(i)) ?? guess
    return rowOffsets(list, gap.value)
  })

  const found = computed<RowWindow>(() => {
    const n = count.value
    if (!on.value) return { start: 0, end: n, before: 0, after: 0 }
    const height = fixed.value
    if (height) {
      const stride = height + gap.value
      const found = rowWindow(scrollTop.value, viewport.value, stride, n, overscan.value)
      return {
        ...found,
        before: found.start > 0 ? Math.max(0, found.before - gap.value) : 0,
        after: found.end < n ? Math.max(0, found.after - gap.value) : 0,
      }
    }
    return measuredWindow(scrollTop.value, viewport.value, offsets.value, overscan.value, gap.value)
  })

  const focusedKey = ref<string | null>(null)
  let focusedAt = -1
  function indexOf(key: string) {
    if (focusedAt >= 0 && focusedAt < count.value && keyAt(focusedAt) === key) return focusedAt
    for (let i = 0; i < count.value; i++) if (keyAt(i) === key) return (focusedAt = i)
    return -1
  }
  const kept = computed(() => {
    if (!on.value) return []
    const { start, end } = found.value
    const wanted = new Set<number>()
    const asked = toValue(options.keep)
    if (asked != null && asked >= 0 && asked < count.value) wanted.add(asked)
    if (focusedKey.value !== null) {
      const at = indexOf(focusedKey.value)
      if (at >= 0) wanted.add(at)
    }
    return [...wanted].filter((i) => i < start || i >= end).sort((a, b) => a - b)
  })
  const heightOf = (index: number) => (fixed.value ?? offsets.value[index + 1]! - offsets.value[index]! - gap.value) + gap.value

  const range = computed<RowWindow>(() => {
    const window = found.value
    let { before, after } = window
    for (const index of kept.value) {
      if (index < window.start) before = Math.max(0, before - heightOf(index))
      else after = Math.max(0, after - heightOf(index))
    }
    return { ...window, before, after }
  })

  const rows = computed(() => {
    const { start, end } = found.value
    const list: number[] = []
    for (const index of kept.value) if (index < start) list.push(index)
    for (let index = start; index < end; index++) list.push(index)
    for (const index of kept.value) if (index >= end) list.push(index)
    return list
  })

  const listEl = computed(() => (on.value ? (toValue(options.list) ?? null) : null))
  const scrollerEl = shallowRef<HTMLElement | null>(null)
  const pageScrolls = shallowRef(false)

  function findScroller() {
    const list = listEl.value
    if (!list) {
      scrollerEl.value = null
      pageScrolls.value = false
      return
    }
    const given = toValue(options.scroller) ?? scrollParent(list, { self: true })
    scrollerEl.value = given
    pageScrolls.value = !given
  }

  function edge() {
    const scroller = scrollerEl.value
    return scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0
  }

  /* What covers the top of the view, a sticky header: the scroller's own `scroll-padding-top`, as native focus reads it. */
  function covered() {
    const list = listEl.value
    if (!list) return 0
    const box = scrollerEl.value ?? list.ownerDocument.documentElement
    const padding = nodeWindow(list).getComputedStyle(box).scrollPaddingTop
    return padding.endsWith("px") ? Number.parseFloat(padding) || 0 : 0
  }

  function position() {
    const scroller = scrollerEl.value
    if (scroller) return scroller.scrollTop
    return listEl.value ? nodeWindow(listEl.value).scrollY : 0
  }

  let anchor: { key: string; top: number; at: number } | null = null
  function save() {
    anchor = null
    const list = listEl.value
    if (!list || !measuring.value) return
    const from = edge()
    for (const el of list.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`)) {
      const top = el.getBoundingClientRect().top - from
      if (top < -0.5) continue
      anchor = { key: el.getAttribute(ROW_ATTR)!, top, at: position() }
      return
    }
  }

  function hold() {
    const list = listEl.value
    if (!list || !measuring.value || !anchor || Math.abs(position() - anchor.at) > 0.5) return save()
    const el = list.querySelector<HTMLElement>(`[${ROW_ATTR}="${nodeWindow(list).CSS.escape(anchor.key)}"]`)
    const moved = el ? el.getBoundingClientRect().top - edge() - anchor.top : 0
    if (Math.abs(moved) >= 0.5) scrollBy(moved)
    save()
  }

  function read() {
    const list = listEl.value
    if (!list) return
    save()
    const win = nodeWindow(list)
    const scroller = scrollerEl.value
    if (scroller === list) {
      scrollTop.value = list.scrollTop
      viewport.value = list.clientHeight
    } else if (scroller) {
      scrollTop.value = edge() - list.getBoundingClientRect().top
      viewport.value = scroller.clientHeight
    } else {
      scrollTop.value = -list.getBoundingClientRect().top
      viewport.value = win.innerHeight
    }
  }

  let frame = 0
  function schedule() {
    const list = listEl.value
    if (!list || frame) return
    frame = nodeWindow(list).requestAnimationFrame(() => {
      frame = 0
      read()
    })
  }

  function scrollBy(delta: number) {
    if (!delta) return
    const scroller = scrollerEl.value
    const by = { top: delta, behavior: "instant" as ScrollBehavior }
    if (scroller) scroller.scrollBy(by)
    else if (listEl.value) nodeWindow(listEl.value).scrollBy(by)
  }

  watch(
    [listEl, count, () => toValue(options.scroller)],
    ([list], _, onCleanup) => {
      findScroller()
      if (!list) return
      const target: EventTarget = scrollerEl.value ?? nodeWindow(list)
      target.addEventListener("scroll", schedule, { passive: true })
      if (pageScrolls.value) nodeWindow(list).addEventListener("resize", schedule, { passive: true })
      gap.value = Number.parseFloat(nodeWindow(list).getComputedStyle(list).rowGap) || 0
      list.style.overflowAnchor = "none"
      const onFocusIn = (event: FocusEvent) => {
        const row = (event.target as Element | null)?.closest?.(`[${ROW_ATTR}]`)
        focusedKey.value = row && list.contains(row) ? row.getAttribute(ROW_ATTR) : null
      }
      const onFocusOut = (event: FocusEvent) => {
        const next = event.relatedTarget as Node | null
        if (!next || !list.contains(next)) focusedKey.value = null
      }
      list.addEventListener("focusin", onFocusIn)
      list.addEventListener("focusout", onFocusOut)
      read()
      onCleanup(() => {
        list.removeEventListener("focusin", onFocusIn)
        list.removeEventListener("focusout", onFocusOut)
        list.style.overflowAnchor = ""
        target.removeEventListener("scroll", schedule)
        nodeWindow(list).removeEventListener("resize", schedule)
      })
    },
    { flush: "post", immediate: true },
  )
  useResizeObserver(scrollerEl, schedule)

  let observer: ResizeObserver | undefined
  function onMeasure(entries: ResizeObserverEntry[]) {
    let changed = false
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      const key = el.getAttribute(ROW_ATTR)
      if (key === null || !el.isConnected) continue
      const size = entry.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height
      if (!size || Math.abs((heights.get(key) ?? -1) - size) < 0.5) continue
      heights.set(key, size)
      changed = true
    }
    if (!changed) return
    if (heights.size > count.value * 2 + 64) {
      const live = new Set(Array.from({ length: count.value }, (_, i) => keyAt(i)))
      for (const key of heights.keys()) if (!live.has(key)) heights.delete(key)
    }
    measured.value++
    void nextTick(hold)
  }

  watch(
    [listEl, estimate, fixed, range],
    ([list, guess, exact]) => {
      observer?.disconnect()
      observer = undefined
      if (!list || !guess || exact || typeof ResizeObserver === "undefined") return
      observer = new (nodeWindow(list).ResizeObserver)(onMeasure)
      for (const el of list.querySelectorAll<HTMLElement>(`[${ROW_ATTR}]`)) observer.observe(el)
    },
    { flush: "post" },
  )
  watch([range, loadedCount], hold, { flush: "post" })

  onScopeDispose(() => {
    observer?.disconnect()
    if (frame && listEl.value) nodeWindow(listEl.value).cancelAnimationFrame(frame)
  })

  function rowAttrs(index: number) {
    const key = keyAt(index)
    return fixed.value ? { [ROW_ATTR]: key, style: { height: `${fixed.value}px` } } : { [ROW_ATTR]: key }
  }

  function shift(top: number, height: number, from: number, view: number, block: "nearest" | "start" | "center") {
    if (block === "start") return top - from
    if (block === "center") return top + height / 2 - from - view / 2
    if (top < from) return top - from
    if (top + height > from + view) return Math.min(top - from, top + height - from - view)
    return 0
  }

  async function scrollToIndex(index: number, block: "nearest" | "start" | "center" = "nearest") {
    const list = listEl.value
    if (!on.value || !list || index < 0 || index >= count.value) return
    read()
    const stride = fixed.value ? fixed.value + gap.value : 0
    const top = stride ? index * stride : offsets.value[index]!
    const height = stride ? fixed.value! : offsets.value[index + 1]! - top - gap.value
    const inset = covered()
    const view = viewport.value - inset
    const guess = shift(top, height, scrollTop.value + inset, view, block)
    if (guess) {
      scrollTop.value += guess
      scrollBy(guess)
    }
    await nextTick()
    const el = list.querySelector<HTMLElement>(`[${ROW_ATTR}="${nodeWindow(list).CSS.escape(keyAt(index))}"]`)
    // Gliding to its place, a row is drawn where it is not: what the window reckons is nearer.
    if (!el || el.getAnimations?.().length) return
    const box = el.getBoundingClientRect()
    const exact = shift(box.top - edge(), box.height, inset, view, block)
    if (Math.abs(exact) >= 0.5) {
      scrollTop.value += exact
      scrollBy(exact)
      await nextTick()
    }
  }

  const unloaded = computed(() => {
    const { start, end } = found.value
    const from = Math.max(start, loadedCount.value)
    return from < end ? { start: from, end } : null
  })

  return { on, range, rows, rowAttrs: rowAttrs as VirtualRows["rowAttrs"], scrollToIndex, size: count, isLoaded, unloaded }
}
