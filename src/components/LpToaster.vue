<script lang="ts">
// The root is reka's renderless provider: the consumer's class and attributes go to the viewport.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * Mount once near the app root. Renders the shared toast queue on the top
 * z-layer (--z-toast) — above modals on purpose. Minimalist look: icon + text
 * + a countdown progress bar. Colors come from tokens, so it follows the theme.
 */
import { useFootLift } from "../composables/foot"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import {
  ToastDescription,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport,
} from "reka-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useId, watch } from "vue"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { prefersReducedMotion } from "../composables/easing"
import { DISMISS_RATIO, rubberBand, shouldDismiss } from "../composables/gesture"
import { createGesture } from "../composables/useGesture"
import { useLabels } from "../composables/useLpConfig"
import { useLook } from "../looks/look"
import { toastUrgency, useToast, type ToastItem } from "../composables/useToast"
import { useSound } from "../sound/useSound"
import { CLOSE_ICON } from "./dropdown"
import LpCopyButton from "./LpCopyButton.vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { extrasFor, joinMenus, type MenuExtras } from "./menuItems"
import LpIcon from "./LpIcon.vue"
import { toneLook } from "./tone"
import { nodeWindow, usePortalTarget, useView, viewDocument, viewWindow } from "../composables/useView"

/** Wording of a toast's controls. */
export type ToasterLabels = {
  dismiss: string
  copy: string
  copied: string
}

/** Where the toasts stand. */
export type ToasterPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right"
/** The toaster's parts, for its `ui` prop, `lpConfig({ ui: { toaster } })` and `[data-part]` CSS. */
export type ToasterPart = "viewport" | "toast" | "icon" | "title" | "message" | "actions" | "action" | "close" | "progress"

const givenClass = useGivenClass()
const props = withDefaults(
  defineProps<{
    labels?: Partial<ToasterLabels>
    /** Where the toasts stand. They slide in from that side and swipe away toward it. */
    position?: ToasterPosition
    /** Icons by kind, over the kit's. */
    icons?: Partial<Record<ToastItem["variant"], string>>
    /** Classes for the toaster's parts: viewport, toast, icon, title, message, actions, action, close, progress. */
    ui?: UiOverrides<ToasterPart>
    /**
     * `stack`: the newest toast in front and the next two peeking behind it,
     * smaller and quiet; pointing at the stack or focusing it fans them into
     * a list (timers wait meanwhile). Unset follows the look (the soft look
     * stacks), else a column.
     */
    layout?: "list" | "stack"
    /**
     * Which toast the stack puts in front. `urgent` (default): an error, then a
     * warning, stays in front while it is up, and calmer news lines up behind
     * it, so "read your mail" never covers "the deploy failed"; newest first
     * within the same urgency. `newest`: strictly the latest in front.
     */
    stackOrder?: "urgent" | "newest"
    /**
     * A toast's right-click menu (also Shift+F10 / the menu key on a focused
     * toast), headed by its title: Copy message, Keep open (stops its timer),
     * Dismiss, Dismiss all. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the toast's: a list, or a function of the toast. */
    menuItems?: MenuExtras<ToastItem>
  }>(),
  { position: "bottom-right", layout: undefined, menu: true },
)
const text = useLabels<ToasterLabels>("toast", { dismiss: "Dismiss", copy: "Copy message", copied: "Copied" }, () => props.labels)

const { queue, dismiss } = useToast()

/*
 * The stack. Every toast stands at the same anchor and is moved to its slot:
 * folded, each one behind the front is raised by PEEK and shrunk a little;
 * open, they sit one above the other GAP apart. Opening, closing, a toast
 * arriving or leaving are all the same move to a new slot. The frame takes the
 * open list's height while open, so the list never slides out from under the
 * pointer that opened it.
 */
const look = useLook()
const stacked = computed(() => (props.layout ?? look.value.toasts ?? "list") === "stack")
/* Merged over the toast's own classes (its `relative` gives way to `absolute`); every slot change glides, near critical, no wobble. */
const STACK_TOAST = "absolute inset-x-4 transition-[translate,scale,opacity,height] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [&>*]:transition-opacity [&>*]:duration-[220ms]"
const PEEK = 14
const GAP = 10
const SHOWN = 3
const fanned = ref(false)
const heights = ref(new Map<string, number>())
let sizer: ResizeObserver | undefined
const ELEMENT_NODE = 1
function measure(at: string, el: Node | null) {
  // A toast whose root is a fragment hands over its text or comment anchor, which has no dataset to key it by.
  if (!stacked.value || !el || el.nodeType !== ELEMENT_NODE) return
  const li = el as HTMLElement
  if (!sizer) {
    sizer = new (nodeWindow(li).ResizeObserver)((entries) => {
      const next = new Map(heights.value)
      for (const e of entries) {
        const key = (e.target as HTMLElement).dataset.lpToastKey
        // scrollHeight: its own height even while folded to the front's.
        if (key) next.set(key, (e.target as HTMLElement).scrollHeight)
      }
      heights.value = next
    })
  }
  if (li.dataset.lpToastKey !== at) {
    li.dataset.lpToastKey = at
    sizer.observe(li)
  }
}
onBeforeUnmount(() => sizer?.disconnect())
const bottomUp = computed(() => props.position.startsWith("bottom"))
/* The front of the stack first: the most urgent, newest first among equals (or strictly newest). */
const order = computed(() => {
  const newest = [...queue].reverse()
  if (props.stackOrder !== "newest") newest.sort((a, b) => toastUrgency(b.variant) - toastUrgency(a.variant))
  return newest.map(tag)
})
function slotOf(at: string) {
  const depth = order.value.indexOf(at)
  const sign = bottomUp.value ? -1 : 1
  if (fanned.value) {
    let offset = 0
    for (let i = 0; i < depth; i++) offset += (heights.value.get(order.value[i]!) ?? 64) + GAP
    return { y: sign * offset, scale: 1, depth, hidden: false }
  }
  return { y: sign * PEEK * Math.min(depth, SHOWN - 1), scale: 1 - 0.05 * Math.min(depth, SHOWN - 1), depth, hidden: depth >= SHOWN }
}
function stackStyle(t: ToastItem) {
  if (!stacked.value) return undefined
  const s = slotOf(tag(t))
  // Folded, the ones behind take the front's height: only their edges show, a taller one never pokes out above or below.
  const front = heights.value.get(order.value[0]!) ?? undefined
  return {
    height: !fanned.value && s.depth > 0 && front ? `${front}px` : undefined,
    translate: `0 ${s.y}px`,
    scale: String(s.scale),
    zIndex: String(100 - s.depth),
    opacity: s.hidden ? "0" : "1",
    pointerEvents: s.hidden ? "none" : undefined,
    transformOrigin: bottomUp.value ? "top center" : "bottom center",
    // Folded, an urgent toast behind shows its tone along the peeking edge: something is waiting there.
    boxShadow: !fanned.value && s.depth > 0 && !s.hidden && toastUrgency(t.variant) > 0 ? `inset 0 0 0 1px ${toneLook(t.variant).color}` : undefined,
  }
}
const frameHeight = computed(() => {
  if (!stacked.value || !order.value.length) return undefined
  const front = heights.value.get(order.value[0]!) ?? 64
  if (!fanned.value) return front + PEEK * Math.min(order.value.length - 1, SHOWN - 1)
  return order.value.reduce((sum, at) => sum + (heights.value.get(at) ?? 64), 0) + GAP * (order.value.length - 1)
})
function onFrameLeave(event: FocusEvent | PointerEvent) {
  const frame = event.currentTarget as HTMLElement
  const to = event.relatedTarget as Node | null
  if (to && frame.contains(to)) return
  // Pointer gone but focus still inside: it stays open for the keyboard.
  if (event.type === "pointerleave" && frame.contains(frame.ownerDocument.activeElement)) return
  fanned.value = false
}

/*
 * F8 takes focus to the toasts. When the toast that had it goes (its action
 * ran, it was dismissed, it timed out), focus moves to the next toast, else
 * back to where it was before F8, not to <body>.
 */
const viewportRef = ref<{ $el: HTMLElement } | null>(null)
let origin: HTMLElement | null = null
function noteOrigin(event: FocusEvent) {
  const from = event.relatedTarget as HTMLElement | null
  if (from && !viewportRef.value?.$el.contains(from)) origin = from
}
useFocusKeeper(() => viewportRef.value?.$el, { fallback: () => (origin?.isConnected ? origin : null) })

/* A toast that arrives while the toaster is up chimes by its kind; the ones already queued at mount do not. */
const sound = useSound()
// Info is something to know, not an arrival: the quiet `info` note, not `notify` (kept for a bell, a message coming in).
const TOAST_SOUND = { success: "success", error: "error", warning: "warning", info: "info" } as const
/** Several toasts in one moment make one sound: the most serious one's. */
const SEVERITY: Record<ToastItem["variant"], number> = { error: 3, warning: 2, success: 1, info: 0 }
const heard = new Set<string>()

/*
 * The stack slides rather than jumps. A new toast lands at the bottom and the
 * ones above used to leap up by its height in a single frame; one leaving let
 * the rest drop the same way. Each toast's layout position (offsetTop, which
 * ignores transforms) is remembered, and when the list changes every toast
 * that moved is played from where it was to where it is (FLIP). The observer
 * fires after the DOM changes and before the frame is painted, so the jump is
 * never seen. Toasts render through reka's portal into the viewport, which is
 * why this watches the DOM rather than a TransitionGroup.
 */
let observer: MutationObserver | undefined
const tops = new WeakMap<Element, number>()

function toastsIn(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("li[data-state]")]
}

function slide(root: Element) {
  if (stacked.value) return
  const reduce = prefersReducedMotion(nodeWindow(root))
  const height = (root as HTMLElement).offsetHeight
  for (const el of toastsIn(root)) {
    const before = tops.get(el)
    const now = el.offsetTop - height
    tops.set(el, now)
    if (before === undefined || before === now || reduce || el.hasAttribute("data-swipe")) continue
    el.animate([{ translate: `0 ${before - now}px` }, { translate: "0 0" }], {
      duration: 220,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    })
  }
}

// The viewport's component root is a wrapper fragment, not the list, so the
// list is found by a mark of its own once it is teleported into place.
const viewportId = useId()
const view = useView()
onMounted(() =>
  nextTick(() => {
    const root = viewDocument(view.value).querySelector(`[data-lp-toasts="${viewportId}"]`)
    if (!root) return
    for (const el of toastsIn(root)) tops.set(el, el.offsetTop - (root as HTMLElement).offsetHeight)
    observer = new (nodeWindow(root).MutationObserver)(() => slide(root))
    observer.observe(root, { childList: true, subtree: true })
  }),
)
onBeforeUnmount(() => observer?.disconnect())

/*
 * Toasts at the bottom stand above a player's buttons and come back down when
 * it closes. The first one appears in its place; only later changes glide.
 */
const lift = useFootLift(
  () => viewDocument(view.value).querySelector<HTMLElement>(`[data-lp-toasts="${viewportId}"]`),
  () => bottomUp.value && queue.length > 0,
)
const glides = ref(false)
watch(
  () => queue.length > 0,
  (now) => (now ? viewWindow(view.value).setTimeout(() => (glides.value = queue.length > 0), 100) : (glides.value = false)),
  { immediate: true, flush: "post" },
)
const viewportStyle = computed(() => {
  const sized = stacked.value && frameHeight.value !== undefined
  const moves = [sized && "height 380ms cubic-bezier(0.22,1,0.36,1)", glides.value && !prefersReducedMotion() && "margin 380ms cubic-bezier(0.22,1,0.36,1)"].filter(Boolean)
  return {
    ...(sized ? { height: `calc(${frameHeight.value}px + 2rem)`, display: "block" } : {}),
    ...(bottomUp.value && lift.value ? { marginBottom: `${lift.value}px` } : {}),
    ...(moves.length ? { transition: moves.join(", ") } : {}),
  }
})

// A toast replaced through its `key` keeps its id and gets a new revision, so
// everything tied to one rendered toast goes by both.
const tag = (t: ToastItem) => `${t.id}:${t.rev}`

/*
 * Keyed by id AND revision: a toast replaced in place ("Saving…" → "Saved", a
 * promise settling) is an outcome too, and used to be silent while the
 * loading toast before it chimed. A replacement of the same kind (a progress
 * update) stays silent, and so does a `quiet` toast.
 */
const heardVariant = new Map<string, ToastItem["variant"]>()
watch(
  () => queue.map(tag).join("|"),
  (_, before) => {
    const sounding: ToastItem[] = []
    for (const t of queue) {
      const id = String(t.id)
      const was = heardVariant.get(id)
      if (!heard.has(tag(t)) && !t.quiet && was !== t.variant) sounding.push(t)
      heard.add(tag(t))
      heardVariant.set(id, t.variant)
    }
    for (const key of [...heard]) if (!queue.some((t) => tag(t) === key)) heard.delete(key)
    for (const id of [...heardVariant.keys()]) if (!queue.some((t) => String(t.id) === id)) heardVariant.delete(id)
    // The first run only learns what is already there.
    if (before === undefined || !sounding.length) return
    const loudest = sounding.reduce((a, b) => (SEVERITY[b.variant] > SEVERITY[a.variant] ? b : a))
    sound.play(TOAST_SOUND[loudest.variant])
  },
  { immediate: true },
)

// Toasts that are playing their exit animation. We don't splice them out of the
// queue immediately on close — that would unmount before `toast-out` can run.
// Instead we flip `open` to false (reka sets data-state=closed → the keyframe
// plays), then drop the toast for real once `animationend` fires. A safety
// timer removes it even if the animationend event is missed (e.g. tab hidden).
const closing = ref<Set<string>>(new Set())

// Escape anywhere closes toasts. Above a player it belongs to where it was pressed: closing the full view must not take Undo with it.
let notMine = false
function noteEscape(event: KeyboardEvent) {
  notMine = lift.value > 0 && !(event.target as Element | null)?.closest?.(`[data-lp-toasts="${viewportId}"]`)
  queueMicrotask(() => (notMine = false))
}

function beginClose(t: ToastItem) {
  const at = tag(t)
  if (closing.value.has(at)) return
  closing.value = new Set(closing.value).add(at)
  // Fallback slightly longer than the 140ms toast-out duration.
  window.setTimeout(() => finishClose(t.id, at), 220)
}

function finishClose(id: number, at: string) {
  if (!closing.value.has(at)) return
  const next = new Set(closing.value)
  next.delete(at)
  closing.value = next
  // Replaced while it was leaving: the new revision stays.
  if (queue.some((t) => tag(t) === at)) dismiss(id)
}

function onAnimEnd(e: AnimationEvent, t: ToastItem) {
  // Only the exit keyframe should trigger removal, not toast-in.
  if (e.animationName === "toast-out") finishClose(t.id, tag(t))
}

const VARIANT_ICON: Record<ToastItem["variant"], string> = {
  info: "lucide:info",
  success: "lucide:circle-check",
  warning: "lucide:triangle-alert",
  error: "lucide:circle-x",
}
const variantIcon = computed(() => ({ ...VARIANT_ICON, ...props.icons }))

/* Where the viewport stands, which way a toast arrives from, and which way it is swiped off. */
const PLACE: Record<ToasterPosition, { box: string; shift: string; swipe: "left" | "right" | "up" | "down" }> = {
  "top-left": { box: "top-(--lp-window-top) left-0 pt-[max(1rem,var(--lp-overlay-safe-top))] pl-[max(1rem,var(--lp-safe-left))]", shift: "--lp-toast-dx:-16px", swipe: "left" },
  "top-center": { box: "top-(--lp-window-top) left-1/2 -translate-x-1/2 pt-[max(1rem,var(--lp-overlay-safe-top))]", shift: "--lp-toast-dx:0;--lp-toast-dy:-16px", swipe: "up" },
  "top-right": { box: "top-(--lp-window-top) right-0 pt-[max(1rem,var(--lp-overlay-safe-top))] pr-[max(1rem,var(--lp-safe-right))]", shift: "--lp-toast-dx:16px", swipe: "right" },
  "bottom-left": { box: "bottom-0 left-0 pb-[max(1rem,var(--lp-safe-bottom))] pl-[max(1rem,var(--lp-safe-left))]", shift: "--lp-toast-dx:-16px", swipe: "left" },
  "bottom-center": { box: "bottom-0 left-1/2 -translate-x-1/2 pb-[max(1rem,var(--lp-safe-bottom))]", shift: "--lp-toast-dx:0;--lp-toast-dy:16px", swipe: "down" },
  "bottom-right": { box: "bottom-0 right-0 pb-[max(1rem,var(--lp-safe-bottom))] pr-[max(1rem,var(--lp-safe-right))]", shift: "--lp-toast-dx:16px", swipe: "right" },
}
const place = computed(() => PLACE[props.position] ?? PLACE["bottom-right"])

const ui = useUi<ToasterPart>(
  "toaster",
  () => ({
    viewport: `fixed z-(--z-toast) flex w-[min(92vw,22rem)] flex-col gap-2 p-4 outline-none ${place.value.box}`,
    toast: `${place.value.swipe === "left" || place.value.swipe === "right" ? "touch-pan-y" : "touch-none"} select-none pointer-events-auto relative overflow-hidden rounded-card border border-line bg-surface-raised shadow-panel data-[state=open]:animate-[toast-in_200ms_var(--ease-emphasized)] data-[state=closed]:animate-[toast-out_140ms_ease]`,
    icon: "mt-0.5 shrink-0",
    title: "text-sm font-semibold text-ink",
    message: "cursor-text select-text break-words text-xs text-muted",
    actions: "mt-2 flex flex-wrap gap-2",
    action: "inline-flex items-center gap-1.5 rounded-control disabled:opacity-60 border border-line bg-surface-soft px-2.5 py-1 text-xs font-medium text-ink outline-none lp-press hover:border-line-strong hover:bg-surface-soft/70 active:scale-95 motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring",
    close: "group -mr-1 -mt-1 rounded-inner p-1 text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    progress: "lp-drain absolute inset-x-0 bottom-0 h-0.5",
  }),
  () => props.ui,
)


/*
 * The countdown bar is the shared drain (.lp-drain): a CSS animation as long as
 * the toast's duration. reka pauses its own auto-dismiss timer while a toast
 * is hovered or focused and resumes it with the time that was left; pausing
 * the animation alongside it does exactly the same, so the bar empties at the
 * moment the toast actually closes, with no clock ticking in the meantime.
 */
const paused = ref<Set<string>>(new Set())

/*
 * How far into its run a toast already was when its bar first rendered (a
 * Toaster mounted after toasts were queued). Remembered per rendered toast,
 * because the style is re-evaluated on every render and a delay that changed
 * under a running animation would jump the bar.
 */
const startOffsets = new Map<string, number>()
function drainStyle(t: ToastItem) {
  const at = tag(t)
  let offset = startOffsets.get(at)
  if (offset === undefined) {
    offset = t.dismissAt === null ? 0 : Math.max(0, t.duration - (t.dismissAt - Date.now()))
    startOffsets.set(at, offset)
  }
  return { animationDuration: `${t.duration}ms`, animationDelay: `${-offset}ms` }
}

// Keyed by every rendered toast, not the count: a toast replaced through its
// `key` leaves the same length behind.
watch(
  () => queue.map(tag).join("|"),
  () => {
    // Drop per-toast state for toasts that have left the queue (e.g. dismissed
    // while hovered) so it can't grow unbounded over a long session. A toast
    // evicted by the queue cap or clear() leaves without an animationend, so
    // the closing set is pruned here too.
    const live = (at: string) => queue.some((t) => tag(t) === at)
    for (const at of startOffsets.keys()) if (!live(at)) startOffsets.delete(at)
    if ([...paused.value].some((at) => !live(at))) paused.value = new Set([...paused.value].filter(live))
    if ([...held.value].some((at) => !live(at))) held.value = new Set([...held.value].filter(live))
    if (closing.value.size) {
      const next = new Set([...closing.value].filter(live))
      if (next.size !== closing.value.size) closing.value = next
    }
  },
)

function onPause(t: ToastItem) {
  paused.value = new Set(paused.value).add(tag(t))
}
function onResume(t: ToastItem) {
  const next = new Set(paused.value)
  next.delete(tag(t))
  paused.value = next
}

/*
 * "Keep open" from a toast's menu: its timer stops for good and its bar halts.
 * reka has no call for that, only the duration it watches, and a new duration
 * does not stop a timer already running: so the toasts are paused (reka's
 * own viewport event, which stops each timer and keeps what was left), this
 * one's duration becomes endless, and the rest resume where they were unless
 * the pointer or focus is still holding them.
 */
const held = ref<Set<string>>(new Set())
const PAUSE = "toast.viewportPause"
const RESUME = "toast.viewportResume"
function keepOpen(t: ToastItem) {
  const at = tag(t)
  const viewport = viewportRef.value?.$el
  const running = !paused.value.has(at)
  if (running) viewport?.dispatchEvent(new CustomEvent(PAUSE))
  held.value = new Set(held.value).add(at)
  if (!running || !viewport) return
  void nextTick(() => {
    if (!viewport.matches(":hover") && !viewport.contains(viewport.ownerDocument.activeElement)) viewport.dispatchEvent(new CustomEvent(RESUME))
  })
}

/* A toast's right-click menu, loaded on the first right-click (also Shift+F10 / the menu key on a focused toast). */
const toastMenu = useMenuHost(
  (event) => {
    const at = (event.target as Element).closest?.<HTMLElement>("[data-lp-toast]")?.dataset.lpToast
    return queue.find((t) => tag(t) === at) ?? null
  },
  (items, t) => {
    const l = items.labels.value
    return {
      title: t.title,
      items: joinMenus(
        [
          items.copyItem(toastText(t), l.copyMessage),
          ...(t.dismissAt && !held.value.has(tag(t)) ? [{ label: l.keepOpen, icon: "lucide:pin", onSelect: () => keepOpen(t) }] : []),
        ],
        [
          { label: l.dismiss, icon: "lucide:x", onSelect: () => beginClose(t) },
          { label: l.dismissAll, icon: "lucide:circle-x", disabled: queue.length < 2, onSelect: () => [...queue].forEach(beginClose) },
        ],
        extrasFor(props.menuItems, t),
      ),
    }
  },
  // Above the toasts, which stand over every other layer.
  { enabled: () => props.menu, ui: { panel: "z-(--z-tooltip)" } },
)

/*
 * reka cancels the click that ends a swipe by adding a listener after ours, so
 * by the time it runs our handler has already acted on it: a swiped-away
 * "View details" toast navigated. The swipe marks the toast instead, and the
 * mark lasts only until that trailing click has had its chance.
 */
let swiped: string | null = null
function onSwipeDone(t: ToastItem) {
  swiped = tag(t)
  window.setTimeout(() => (swiped = null), 0)
}

/*
 * Swipe away on the kit's gesture engine, by the rule a drawer closes by: past
 * a quarter of the toast toward its side, or flung that way at release. reka's
 * own swipe is off; its timers and announcements stay. While a finger holds a
 * toast the toasts pause, as they do under a hovering pointer. A toast let go
 * short of the line springs back; one swiped away leaves from where it was.
 */
const swipes = ref<Map<string, { offset: number; dragging: boolean; gone: number | null }>>(new Map())
const gestures = new Map<string, ReturnType<typeof createGesture>>()
const swipeAxis = computed(() => (place.value.swipe === "left" || place.value.swipe === "right" ? "x" : "y"))
const swipeSign = computed(() => (place.value.swipe === "left" || place.value.swipe === "up" ? -1 : 1))
function setSwipe(at: string, value: { offset: number; dragging: boolean; gone: number | null } | null) {
  const next = new Map(swipes.value)
  if (value) next.set(at, value)
  else next.delete(at)
  swipes.value = next
}
function pauseAll(pause: boolean) {
  const viewport = viewportRef.value?.$el as HTMLElement | undefined
  if (!viewport) return
  if (pause) return viewport.dispatchEvent(new CustomEvent(PAUSE))
  if (!viewport.matches(":hover") && !viewport.contains(viewport.ownerDocument.activeElement)) viewport.dispatchEvent(new CustomEvent(RESUME))
}
function swipeOf(t: ToastItem) {
  const at = tag(t)
  let gesture = gestures.get(at)
  if (gesture) return gesture.handlers
  let size = 0
  gesture = createGesture({
    axis: swipeAxis.value,
    ignore: "button, a[href], input, textarea, [data-part=message]",
    enabled: () => !closing.value.has(at),
    onDragStart: ({ event }) => {
      const box = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect()
      size = (swipeAxis.value === "x" ? box?.width : box?.height) ?? 0
      pauseAll(true)
    },
    onDrag: ({ movement }) => {
      const toward = (swipeAxis.value === "x" ? movement.x : movement.y) * swipeSign.value
      setSwipe(at, { offset: toward >= 0 ? toward : rubberBand(toward, size || 1, 0.2), dragging: true, gone: null })
    },
    onDragEnd: ({ velocity, cancelled }) => {
      const offset = swipes.value.get(at)?.offset ?? 0
      const speed = (swipeAxis.value === "x" ? velocity.x : velocity.y) * swipeSign.value
      onSwipeDone(t)
      pauseAll(false)
      if (!cancelled && shouldDismiss({ offset, velocity: speed, size, ratio: DISMISS_RATIO })) {
        setSwipe(at, { offset, dragging: false, gone: offset + size * 0.5 })
        beginClose(t)
        return
      }
      setSwipe(at, { offset: 0, dragging: false, gone: null })
    },
  })
  gestures.set(at, gesture)
  return gesture.handlers
}
function swipeStyle(t: ToastItem) {
  const s = swipes.value.get(tag(t))
  if (!s) return undefined
  const px = s.offset * swipeSign.value
  const shift = s.gone === null ? undefined : s.gone * swipeSign.value
  return {
    transform: swipeAxis.value === "x" ? `translate3d(${px}px, 0, 0)` : `translate3d(0, ${px}px, 0)`,
    transition: s.dragging || prefersReducedMotion() ? "none" : "transform 200ms cubic-bezier(0.2, 0, 0, 1)",
    ...(shift === undefined ? {} : swipeAxis.value === "x" ? { "--lp-toast-dx": `${shift}px`, "--lp-toast-dy": "0px" } : { "--lp-toast-dx": "0px", "--lp-toast-dy": `${shift}px` }),
  }
}
watch(
  () => queue.map(tag).join("|"),
  () => {
    for (const [at, gesture] of gestures) {
      if (queue.some((t) => tag(t) === at)) continue
      gesture.dispose()
      gestures.delete(at)
      if (swipes.value.has(at)) setSwipe(at, null)
    }
  },
)
onBeforeUnmount(() => {
  for (const gesture of gestures.values()) gesture.dispose()
})

const busy = ref<Set<string>>(new Set())

async function settle(t: ToastItem, run: () => void | Promise<void>) {
  const at = tag(t)
  if (busy.value.has(at)) return
  busy.value = new Set(busy.value).add(at)
  try {
    await run()
    beginClose(t)
  } finally {
    const next = new Set(busy.value)
    next.delete(at)
    busy.value = next
  }
}

/*
 * An error is something people need to pass on, so its text can be selected
 * and copied. reka sets user-select: none on the toast and starts a swipe on
 * any press, which made the message impossible to select: the description
 * opts back into selection and keeps its presses from starting a swipe. A
 * click that ends a selection is not a click on the toast.
 */
const copyable = (t: ToastItem) => t.variant === "error" || t.variant === "warning"
// Read on click rather than bound, so a toast whose text is updated in place copies what it now says.
const toastText = (t: ToastItem) => () => [t.title, t.message, t.details, t.context].filter(Boolean).join("\n")

function selecting(): boolean {
  return Boolean(viewWindow(view.value).getSelection()?.toString())
}

function runClick(t: ToastItem) {
  if (swiped === tag(t) || selecting()) return
  if (t.onClick) return settle(t, t.onClick)
}

function runAction(t: ToastItem, action: NonNullable<ToastItem["actions"]>[number]) {
  return settle(t, action.onClick)
}

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()

/* Everything but the class (merged above) lands on the viewport too. */
const toasterAttrs = useAttrs()
const viewportAttrs = computed(() => {
  const { class: _class, ...rest } = toasterAttrs
  return rest
})
</script>

<template>
  <ToastProvider :swipe-direction="place.swipe" disable-swipe>
    <ToastRoot
      v-for="t in queue"
      :key="tag(t)"
      :open="!closing.has(tag(t))"
      :duration="held.has(tag(t)) ? Infinity : t.duration"
      :type="t.variant === 'error' || t.variant === 'warning' ? 'foreground' : 'background'"
      :ref="(el) => measure(tag(t), (el as { $el?: Node } | null)?.$el ?? null)"
      :class="mergeClass(ui.toast, t.onClick && 'cursor-pointer', stacked && STACK_TOAST, stacked && (bottomUp ? 'bottom-4' : 'top-4'), stacked && !fanned && order.indexOf(tag(t)) > 0 && '[&>*]:opacity-0')"
      :style="[stackStyle(t), swipeStyle(t)]"
      v-bind="swipeOf(t)"
      :data-swipe="swipes.get(tag(t))?.dragging ? 'move' : undefined"
      data-part="toast"
      :data-lp-toast="tag(t)"
      :data-variant="t.variant"
      @contextmenu="toastMenu.onContextMenu"
      @escape-key-down="noteEscape"
      @update:open="(open) => !open && !notMine && beginClose(t)"
      @animationend="(e: AnimationEvent) => onAnimEnd(e, t)"
      @pause="onPause(t)"
      @resume="onResume(t)"
      @click="runClick(t)"
    >
      <!-- #toast is the app's own layout for a toast; the root (its swipe, its
           timer, its announcement) and the countdown stay the kit's. -->
      <slot name="toast" :toast="t" :close="() => beginClose(t)" :run-action="(action: NonNullable<ToastItem['actions']>[number]) => runAction(t, action)">
      <div class="flex items-start gap-3 p-3.5">
        <LpIcon
          :name="variantIcon[t.variant]"
          :size="18"
          :class="[ui.icon, toneLook(t.variant).text]"
          data-part="icon"
          :data-icon="variantIcon[t.variant]"
        />
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <ToastTitle v-if="t.title" :class="ui.title" data-part="title">
            {{ t.title }}
          </ToastTitle>
          <ToastDescription
            :class="ui.message"
            data-part="message"
            @pointerdown.stop
          >
            {{ t.message }}
          </ToastDescription>

          <div
            v-if="t.actions?.length"
            :class="ui.actions"
            data-part="actions"
            @click.stop
          >
            <button
              v-for="(action, i) in t.actions"
              :key="i"
              type="button"
              :disabled="busy.has(tag(t))"
              :aria-busy="busy.has(tag(t)) || undefined"
              :class="ui.action"
              data-part="action"
              @click="runAction(t, action)"
            >
              <LpIcon v-if="action.icon" :name="action.icon" :size="14" />
              {{ action.label }}
            </button>
          </div>
        </div>

        <!-- Sized to the dismiss button beside it rather than to LpButton's
             scale; the click stays off the toast, whose own click would run
             its action or close it. -->
        <LpCopyButton
          v-if="copyable(t)"
          :value="toastText(t)"
          variant="muted"
          :icon-size="15"
          class="-mt-1 size-auto aspect-auto rounded-inner p-1 hover:bg-transparent"
          :labels="{ copy: text.copy, copied: text.copied }"
          @click.stop
        />
        <button
          type="button"
          :class="ui.close"
          data-part="close"
          :aria-label="text.dismiss"
          @click.stop="beginClose(t)"
        >
          <LpIcon
            name="lucide:x"
            :size="16"
            :class="CLOSE_ICON"
          />
        </button>
      </div>
      </slot>

      <!-- Countdown progress bar -->
      <div
        v-if="t.dismissAt"
        :class="[ui.progress, toneLook(t.variant).bg]"
        data-part="progress"
        :style="drainStyle(t)"
        :data-paused="paused.has(tag(t)) || held.has(tag(t)) || undefined"
      />
    </ToastRoot>

    <!-- Teleported to body so the viewport escapes any stacking context the
         consumer's app root creates (e.g. an opaque `#app { z-index }` wrapper).
         Modals portal to body too, so both compare at the same root level and
         --z-toast (200) > --z-modal (110) wins as intended. -->
    <Teleport :to="portalTo">
      <ToastViewport
        ref="viewportRef"
        v-bind="viewportAttrs"
        @focusin="(e: FocusEvent) => { noteOrigin(e); if (stacked) fanned = true }"
        @focusout="(e: FocusEvent) => stacked && onFrameLeave(e)"
        @pointerenter="stacked && (fanned = true)"
        @pointerleave="(e: PointerEvent) => stacked && onFrameLeave(e)"
        :data-lp-toasts="viewportId"
        :class="mergeClass(ui.viewport, givenClass())"
        :style="[place.shift, viewportStyle]"
        data-part="viewport"
        :data-position="position"
      />
    </Teleport>
    <LazyMenu v-if="toastMenu.wanted.value" v-bind="toastMenu.props" />
  </ToastProvider>
</template>
