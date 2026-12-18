<script lang="ts">
import { clamp } from "../composables/clamp"
import { ref as sharedRef, type Ref } from "vue"

// One pull at a time across every edge-open drawer on the page, pinned to a
// global symbol so a barrel and a deep import still share it.
const EDGE_KEY = Symbol.for("@leavepulse/ui:drawer-edge-owner")
type GlobalWithEdge = typeof globalThis & { [EDGE_KEY]?: Ref<symbol | null> }
const edgeOwner = ((globalThis as GlobalWithEdge)[EDGE_KEY] ??= sharedRef<symbol | null>(null))

// The root is DrawerRoot, which renders nothing of its own: the consumer's
// class and attributes go on the panel.
export default { inheritAttrs: false }

/** The drawer's parts, for its `ui` prop, `lpConfig({ ui: { drawer } })` and `[data-part]` CSS. */
export type DrawerPart = "panel" | "handle" | "header" | "title" | "description" | "close" | "body" | "footer"

/** Wording of the drawer's close button. */
export type DrawerLabels = {
  close: string
}
</script>

<script setup lang="ts">
/*
 * Side / bottom panel built on vaul-vue (drag-driven drawer over reka's Dialog
 * primitive — same base as the rest of the kit, so accessibility and the token
 * theming carry over). Over the old reka-Dialog version this adds drag-to-
 * dismiss with inertia, snap points, a draggable handle and an optional
 * scale-background effect. Side drawers swipe on the kit's gesture engine
 * instead (see the edge pull below); vaul drags sheets. Slot/prop surface stays backwards compatible: `side`
 * still works (mapped onto `direction`), plus `size`/`width`/title/footer.
 *
 * scale-background note: the effect scales the page behind the drawer, so the
 * host app must wrap its root in an element with `[vaul-drawer-wrapper]` (and a
 * solid background) for vaul to find and transform. Without it the drawer still
 * works — the background just doesn't scale.
 */
import { useSound } from "../sound/useSound"
import {
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
} from "vaul-vue"
import { computed, onBeforeUnmount, ref, useAttrs, useSlots, watch } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { mergeClass } from "../composables/useMergedClass"
import { CLOSE_ICON } from "./dropdown"
import { prefersReducedMotion } from "../composables/easing"
import { useCloseGuard, type CloseGuard } from "../composables/useCloseGuard"
import { useGlass } from "../composables/useGlass"
import { useModelOverlayHistory, type OverlayHistoryMode } from "../composables/useOverlayHistory"
import { useDialogFocus, type DialogInitialFocus } from "../composables/dialogFocus"
import { SCRIM_MOTION, leaveAsOne } from "./overlayMotion"
import { useLabels } from "../composables/useLpConfig"
import { usePersisted } from "../composables/usePersisted"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpDraftNotice from "./LpDraftNotice.vue"
import type { DraftNoticeModel } from "../composables/useFormDraft"
import LpScrollArea from "./LpScrollArea.vue"
import { anyModalOpen, useModalLayer } from "./modalDepth"
import { startPointerDrag } from "../composables/pointerDrag"
import { createDragSession, createVelocityTracker, rubberBand, shouldDismiss, TOUCH_SLOP, type DragSession } from "../composables/gesture"
import { anywhereLock, cssPx, ownsSideways, pullStarts, SHEET_CLOSE_RATIO, sheetCloses, type PullFrom } from "./drawerPull"
import { createGesture, type GestureEnd, type GestureState } from "../composables/useGesture"
import { isElement, nodeWindow, useOutsideGuard, usePortalTarget, useView, viewDocument, viewWindow } from "../composables/useView"

type Direction = "top" | "bottom" | "left" | "right"

const props = withDefaults(
  defineProps<{
    open?: boolean
    /** Edge the drawer attaches to. `side` is a back-compat alias (left/right). */
    direction?: Direction
    side?: "left" | "right"
    title?: string
    description?: string
    /**
     * Size preset along the drawer's main axis (width for left/right, height
     * for top/bottom). `full` covers the screen: no rounding, no border, no
     * resize, and its content never drags it (a full-screen editor, a viewer).
     */
    size?: "sm" | "md" | "lg" | "xl" | "full"
    /** Explicit size override (any CSS length), wins over `size`. */
    width?: string
    /** Drag-to-dismiss + click-outside. Set false to force a controlled close. */
    dismissible?: boolean
    /** Fractions (0–1) or px strings the drawer snaps between, nearest edge first. */
    snapPoints?: (number | string)[]
    /** Show the drag handle (auto-on for bottom/top sheets). */
    handle?: boolean
    /** Only the handle initiates a drag — frees inner content to scroll. */
    handleOnly?: boolean
    /** Scale the [vaul-drawer-wrapper] background while open. */
    scaleBackground?: boolean
    /**
     * Drag fraction (0–1) past which a release dismisses. Default 0.25; a
     * flick toward the edge closes from any distance.
     */
    closeThreshold?: number
    /**
     * Auto-tag interactive descendants (input, textarea, select, button, links,
     * [contenteditable]) with data-vaul-no-drag so a drag can't start on them —
     * you can select text / use controls without dragging the drawer. On by
     * default; the drawer still drags from empty space, the handle and header.
     */
    noDragControls?: boolean
    /**
     * Mark the entire body as non-draggable: the drawer then only drags from the
     * handle/header. Stronger than noDragControls — use for form-heavy drawers.
     */
    noDragContent?: boolean
    /**
     * Open by dragging in from the screen edge (Discord-style). A touch that
     * starts within `edgeSize` of the edge and travels inward drags a preview of
     * the panel (with its content) under the finger; a release past
     * `edgeOpenThreshold`, or a quick flick, opens the drawer. Nothing is laid
     * over the edge, so taps there still reach the page. Left/right drawers only.
     */
    edgeOpen?: boolean
    /**
     * Where the `edgeOpen` pull may start. `"edge"`: within `edgeSize` of the
     * screen edge. Android's gesture navigation owns that edge, and a swipe
     * starting there is the system's Back, not the drawer. `"anywhere"`
     * (recommended on Android): a clearly sideways pan from any point of the
     * page, except on something that moves sideways itself (a carousel, a
     * scrolling row, a slider, a swipe deck, a field) or inside
     * `[data-lp-no-edge-pull]`, and never while the page is still scrolling.
     * Both start past `--lp-gesture-inset-left` / `--lp-gesture-inset-right`
     * (0 unless a native wrapper sets them to the system's strip). `"off"`:
     * no pull opens the drawer, whatever `edgeOpen` says (a phone app that
     * moves by its bottom bar alone).
     */
    pullFrom?: PullFrom
    /**
     * Tailwind breakpoint at and above which the edge pull is ignored. Pass the
     * same breakpoint at which the host switches to the drawer (LpSidebar
     * does), so a wide touch screen with the rail visible doesn't pull it too.
     */
    edgeBreakpoint?: "sm" | "md" | "lg" | "xl"
    /**
     * Distance (px) from the edge within which a touch can start a pull,
     * counted from the end of the system's gesture strip
     * (`--lp-gesture-inset-left` / `-right`). Wide enough to start a thumb's
     * width in; on Android the system's Back may still take a pull this close
     * to the edge, which is what `pullFrom="anywhere"` is for.
     */
    edgeSize?: number
    /** Fraction (0–1) of the panel width the pull must reach to open on release. */
    edgeOpenThreshold?: number
    /**
     * Let the user drag the inner edge to resize the panel (horizontal drawers
     * only — e.g. a logs panel whose long lines overflow). The new size is kept
     * for the session. Min/max bound the drag.
     */
    resizable?: boolean
    /** Min main-axis size while resizing (any CSS length). Default 22rem. */
    minSize?: string
    /** Max main-axis size while resizing (any CSS length). Default 96vw. */
    maxSize?: string
    /**
     * Remember the width the user dragged to under this key, across visits
     * (in the kit's storage, see `usePersisted`). Without it the width lasts
     * as long as the component.
     */
    persist?: string
    /**
     * Something would be lost by closing: `true` asks "Discard changes?" first
     * (and warns on leaving the page), a function asks the app. While a guard
     * is set the drawer closes by its button, the scrim or Escape only: a
     * swipe has already carried the panel away before it could be asked.
     */
    guard?: CloseGuard
    /**
     * Frosted glass instead of a solid panel: the page shows through,
     * blurred, under a lighter scrim (.lp-glass-overlay, .lp-scrim--light).
     * A look, not a behaviour, so it is the app's call: unset follows
     * `provideGlass`, and without one it is off.
     */
    glass?: boolean
    /** Accessible name for a drawer without a visible `title`. */
    ariaLabel?: string
    /**
     * The body fills the panel's height instead of scrolling as a whole: a
     * flex column the content sizes itself in, for content that scrolls on
     * its own — a log, an editor, a list beside a preview. Off, the body
     * scrolls and its content keeps its natural height.
     */
    fill?: boolean
    /**
     * Browser Back closes it, and opening it adds a history entry. Unset
     * follows `provideOverlayHistory` (off without one); `"reopen"` also
     * opens it again on Forward; `false` keeps it out of history, for an
     * overlay the app already drives from its route.
     */
    history?: OverlayHistoryMode
    labels?: Partial<DrawerLabels>
    /**
     * A `useFormDraft` session: its LpDraftNotice is drawn at the top of the
     * body (Restore / Discard for a waiting draft, a quiet line after one was
     * put back) and folds away when there is nothing to say.
     */
    draft?: DraftNoticeModel | null
    /** Show the close button in the header (the default). */
    closable?: boolean
    /**
     * Where the keyboard lands when the drawer opens, by the kit's one window
     * focus policy (see `DialogInitialFocus`): `"auto"` (default) puts a new,
     * empty form on its first field, a form being edited or a view on the
     * drawer itself (no ring; Tab goes to the first control), a declared
     * primary action on that action. Never the close button.
     */
    initialFocus?: DialogInitialFocus
    /**
     * Enter in a one-line field presses the primary action, Ctrl/Cmd+Enter
     * presses it from anywhere in the drawer. On by default; a field opts out
     * with `data-lp-no-enter-submit`.
     */
    enterSubmits?: boolean
    /** Classes for the drawer's parts: panel, handle, header, title, description, close, body, footer. */
    ui?: UiOverrides<DrawerPart>
  }>(),
  {
    closable: true,
    initialFocus: undefined,
    enterSubmits: true,
    history: undefined,
    side: "right",
    size: "sm",
    dismissible: true,
    handle: undefined,
    noDragControls: true,
    edgeSize: 72,
    pullFrom: "edge",
    edgeOpenThreshold: 0.3,
    minSize: "22rem",
    maxSize: "96vw",
    glass: undefined,
  },
)

const frosted = useGlass(() => props.glass)
const text = useLabels<DrawerLabels>("drawer", { close: "Close" }, () => props.labels)

const emit = defineEmits<{
  (e: "update:open", value: boolean): void
}>()

// `direction` wins; otherwise fall back to the legacy `side`.
const dir = computed<Direction>(() => props.direction ?? props.side ?? "right")
const isHorizontal = computed(() => dir.value === "left" || dir.value === "right")
const isSheet = computed(() => dir.value === "top" || dir.value === "bottom")

// Handle defaults on for top/bottom sheets (where dragging a handle is the norm).
const showHandle = computed(() => props.handle ?? isSheet.value)

const SIZES = { sm: 22, md: 28, lg: 36, xl: 48 } // rem along the main axis
const full = computed(() => props.size === "full")

// Geometry per edge. The cross-axis is pinned to the viewport; the main axis
// takes the size preset. vaul drives the open/close transform itself, so we
// don't add slide keyframes — only the resting box + rounding toward the centre.
/*
 * The drawer joins the same stack as LpModal. It painted at the fixed
 * --z-overlay/--z-modal rungs, so a dialog opened from it (a picker inside a
 * settings drawer) claimed those same rungs and the tie went to DOM order —
 * the drawer, portalled later on reopen, covered the dialog it had opened.
 */
const contentRef = ref<{ $el: HTMLElement } | null>(null)
const { claim, release, layer } = useModalLayer({ element: () => contentRef.value?.$el })
watch(() => props.open, (open) => (open ? claim() : release()), { immediate: true })

const dialogFocus = useDialogFocus({
  panel: () => contentRef.value?.$el,
  open: () => !!props.open,
  initialFocus: () => props.initialFocus,
  enterSubmits: () => props.enterSubmits,
})

/*
 * The drawer leaves as it was, in one piece, however the app empties it in
 * the tick it closes it (see leaveAsOne). The copy carries vaul's attributes,
 * so it slides out on vaul's own keyframes.
 */
let restore = () => {}
watch(
  () => !!props.open,
  (open, was) => {
    if (open) {
      restore()
      restore = () => {}
    } else if (was) {
      restore = leaveAsOne(contentRef.value?.$el)
    }
  },
  { flush: "sync" },
)
const sound = useSound()
// Immediate: one mounted already open (by useOverlay, behind a v-if) opens with its sound too.
watch(() => props.open, (open, was) => {
  if (open || was) sound.play(open ? "open" : "close")
}, { immediate: true })
onBeforeUnmount(release)

const contentClass = computed(() => {
  const surface = frosted.value ? (layer.value.nested ? "lp-glass-overlay lp-glass-overlay--nested" : "lp-glass-overlay") : "bg-surface-raised"
  const base = `fixed z-(--z-modal) flex flex-col border-line ${surface} shadow-panel outline-none`
  // The panel pads itself by the safe area of each screen edge it touches, so
  // on a phone with a notch or a home indicator its header, close button and
  // last row stay clear of them while its surface still reaches the edge.
  const map: Record<Direction, string> = {
    left: "inset-y-0 left-0 border-r rounded-r-card pt-[var(--lp-safe-top)] pb-[var(--lp-safe-bottom)] pl-[var(--lp-safe-left)]",
    right: "inset-y-0 right-0 border-l rounded-l-card pt-[var(--lp-safe-top)] pb-[var(--lp-safe-bottom)] pr-[var(--lp-safe-right)]",
    top: "inset-x-0 top-0 border-b rounded-b-card pt-[var(--lp-safe-top)] pl-[var(--lp-safe-left)] pr-[var(--lp-safe-right)]",
    bottom: "inset-x-0 bottom-0 border-t rounded-t-card pb-[var(--lp-safe-bottom)] pl-[var(--lp-safe-left)] pr-[var(--lp-safe-right)]",
  }
  return [base, map[dir.value], full.value ? "rounded-none border-0" : ""]
})

// User-resized main-axis size (px), null until the handle is dragged. Kept for
// the component's lifetime so reopening keeps the chosen width, and across
// visits under `persist`.
const resizedPx = usePersisted<number | null>(
  () => props.resizable && props.persist && `lp-drawer:${props.persist}`,
  null,
  { validate: (value): value is number | null => value === null || (typeof value === "number" && value > 0) },
)

/*
 * vaul slides the panel away first and reports the close after, so a guard
 * cannot veto it there. While one is armed vaul is told the drawer is not
 * dismissible and the drawer's own ways out ask before emitting.
 */
const { allowClose, armed } = useCloseGuard(() => props.guard, () => !!props.open)
const guarded = computed(() => props.dismissible && armed())
async function requestClose() {
  if (await allowClose()) emit("update:open", false)
}

// For the app's own "Cancel": closes through `guard`, as the drawer's own
// ways out do. Handed to the body and footer slots, and exposed.
defineExpose({ close: requestClose })

useModelOverlayHistory({
  mode: () => props.history,
  open: () => !!props.open,
  setOpen: (open) => emit("update:open", open),
  allowClose,
})

// The header's close button is vaul's own and would slide the panel away at
// once; with a guard it asks first and closes through the same path as above.
function guardClose(event: MouseEvent) {
  if (!armed()) return
  event.preventDefault()
  event.stopImmediatePropagation()
  void requestClose()
}

function guardEscape(event: KeyboardEvent) {
  if (!guarded.value) return
  event.preventDefault()
  void requestClose()
}

const sizeStyle = computed(() => {
  // When snapPoints drive the height, let vaul own the main-axis size.
  if (props.snapPoints?.length && isSheet.value) return undefined
  // A live resize wins over the preset/width.
  if (full.value) return isHorizontal.value ? { width: "100vw" } : { height: "100dvh" }
  if (props.resizable && isHorizontal.value && resizedPx.value != null) {
    // Capped live: a width dragged or remembered on a wide window must still
    // fit once the window shrinks or the device turns.
    return { width: `min(${resizedPx.value}px, ${props.maxSize})` }
  }
  const len = props.width ?? `min(${isHorizontal.value ? "94vw" : "94dvh"}, ${SIZES[props.size as keyof typeof SIZES]}rem)`
  return isHorizontal.value ? { width: len } : { height: len }
})

// Resolve a CSS length to px against the viewport. Only px, rem, vw and vh are
// read; anything else (calc(), min()) comes back NaN and the caller falls back
// to the viewport, while the CSS itself still applies the length as written.
function toPx(css: string, win?: Window): number {
  const n = Number.parseFloat(css)
  if (css.endsWith("rem")) {
    const view = win ?? (typeof window === "undefined" ? null : window)
    const root = view ? Number.parseFloat(view.getComputedStyle(view.document.documentElement).fontSize) || 16 : 16
    return n * root
  }
  if (css.endsWith("vw")) return (n / 100) * (win ?? window).innerWidth
  if (css.endsWith("vh")) return (n / 100) * (win ?? window).innerHeight
  if (css.endsWith("px") || /^[\d.]+$/.test(css.trim())) return n
  return Number.NaN
}

// Drag the inner edge to resize. For a right drawer the panel grows as the
// pointer moves left (width = viewportRight − clientX); mirror for left. The
// pointer is captured, so a release over an iframe or outside the window still
// ends the drag, and a cancelled touch ends it too.
let endResize: (() => void) | null = null

function startResize(e: PointerEvent) {
  if (!props.resizable || !isHorizontal.value) return
  endResize?.()
  // The window the panel lives in: an LpFrame's, inside one.
  const win = nodeWindow(e.currentTarget as Node)
  const fromRight = dir.value === "right"
  const min = toPx(props.minSize, win)
  const max = toPx(props.maxSize, win)
  endResize = startPointerDrag(e, {
    cursor: "ew-resize",
    move(ev) {
      const raw = fromRight ? win.innerWidth - ev.clientX : ev.clientX
      resizedPx.value = Math.max(Number.isNaN(min) ? 0 : min, Math.min(Number.isNaN(max) ? win.innerWidth : Math.min(max, win.innerWidth), raw))
    },
    end() {
      endResize = null
    },
  })
}

onBeforeUnmount(() => endResize?.())

const slots = useSlots()
const hasHeader = computed(() => Boolean(props.title || slots.title || slots.header))

// Body padding. The handle or the header already own the top edge, so drop the
// body's top padding when either is present; otherwise pad evenly.
// The top padding eases with the handle's fold, on the same token and curve.
const PAD_EASE = "transition-[padding] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
const padClass = computed(() => {
  const horizontal = `px-5 pb-5 ${PAD_EASE}`
  if (showHandle.value || hasHeader.value) return `${horizontal} pt-0`
  return `p-5 ${PAD_EASE}`
})

// Header padding is edge-independent (the side-drawer bug was deriving it from
// padClass, which left side drawers with no horizontal inset). Always inset
// horizontally + separate from the body; trim the top when a handle sits above.
const headerClass = computed(() => `${showHandle.value ? "px-5 pb-4 pt-1" : "px-5 pb-4 pt-5"} ${PAD_EASE}`)

const ui = useUi<DrawerPart>(
  "drawer",
  () => ({
    panel: (contentClass.value as string[]).join(" "),
    handle: "mx-auto my-2 h-1.5 w-12 shrink-0 cursor-grab rounded-pill bg-line-strong transition-colors hover:bg-muted active:cursor-grabbing",
    header: `flex items-start justify-between gap-4 ${headerClass.value}`,
    title: "text-base font-semibold text-ink",
    description: "text-sm text-muted",
    close: "group flex shrink-0 items-center rounded-inner p-1 text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    body: `min-w-0 ${padClass.value}`,
    footer: "flex justify-end gap-2 px-5 pb-5 pt-4",
  }),
  () => props.ui,
)
/* The consumer's class wins over everything on the panel; other attributes land there too. */
const attrs = useAttrs()
const panelAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})
const panelClass = computed(() => mergeClass(ui.value.panel, attrs.class as string | undefined))

// vaul aborts a drag whose pointerdown lands on (or inside) a [data-vaul-no-drag]
// element. We tag interactive descendants so the drawer can't be dragged off a
// field/control — text selection and clicks work, drag still starts on blank
// space. Re-runs on update so it covers slot content that mounts/changes later.
const NO_DRAG_SELECTOR =
  "input, textarea, select, button, a[href], label, [contenteditable=''], [contenteditable='true']"
function tagNoDrag(el: HTMLElement, { value }: { value: boolean }) {
  if (!value) return
  for (const node of el.querySelectorAll<HTMLElement>(NO_DRAG_SELECTOR)) {
    node.setAttribute("data-vaul-no-drag", "")
  }
}
const vNoDragControls = {
  mounted: tagNoDrag,
  updated: tagNoDrag,
}

// ── Side drawers: pulled open from the edge, swiped shut ───────────────────
// One gesture model for both ways, on the kit's drag session (gesture.ts): a
// press becomes a pull once it travels past the slop and mostly sideways, a
// vertical start is a scroll and is let go, the panel's edge follows the
// finger 1:1, and a release completes when it is past `edgeOpenThreshold` /
// `closeThreshold` of the panel or was a flick (shouldDismiss), otherwise it
// springs back. A cancelled touch (the system took it) never completes.
//
// Opening is watched on the document with touch events rather than on an
// overlay strip: a strip over the screen edge swallowed every tap there, and
// only a non-passive touchmove can stop the page scrolling mid-gesture. The
// zone reaches `edgeSize` in from the edge, so a pull can start a thumb's
// width in, clear of the system's own back gesture at the very edge. While
// pulling, a preview of the real panel content follows the finger, then hands
// off to the real drawer without a second slide.
//
// Closing is useGesture on the panel and the scrim (touch and pen; a mouse
// closes with the scrim, Escape or the button). vaul's own drag is off for
// side drawers, so there is one behaviour, not two.
const BREAKPOINT_PX = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const
// Controls whose own drag must win over the pull, plus explicit opt-outs.
const EDGE_IGNORE =
  "input, textarea, select, [contenteditable=''], [contenteditable='true'], div[data-vaul-no-drag], [data-lp-no-edge-pull]"

// 0 (closed) … 1 (fully pulled in). Drives the preview transform + scrim.
const peek = ref(0)
const peeking = ref(false)
// True while we hand off from the finger-preview to the real drawer, so vaul's
// own open animation is suppressed — the preview has already slid it in, a
// second slide would look like a double-open.
const handingOff = ref(false)
// vaul plays slideFromLeft whenever data-vaul-animate is absent, so lifting it
// right after the hand-off restarted the open slide from off-screen — the panel
// visibly opened twice. It stays on for as long as the drawer is open and goes
// with the close, which keeps vaul's close animation.
const skipOpenSlide = ref(false)
watch(
  () => props.open,
  (open) => {
    if (open) {
      shut.value = 0
      return
    }
    skipOpenSlide.value = false
    // Closing mid-resize removes the grip, which takes its capture events along.
    endResize?.()
  },
)

// Resolve the panel's main-axis size in px to map drag distance → progress.
function panelPx(): number {
  const vw = typeof window === "undefined" ? 0 : edgeWindow().innerWidth
  if (full.value) return vw
  const preset = toPx(`${SIZES[props.size as keyof typeof SIZES]}rem`)
  const resized = props.resizable ? resizedPx.value : null
  const cap = resized ?? (props.width ? toPx(props.width) : preset)
  return Math.min(vw * 0.94, Number.isFinite(cap) ? cap : preset)
}

// The window the drawer renders in (an LpFrame's, inside one).
const view = useView()
const edgeWindow = () => viewWindow(view.value)

const pulls = computed(() => props.edgeOpen && props.pullFrom !== "off")

function edgeEnabled(): boolean {
  if (!pulls.value || !isHorizontal.value || props.open || handingOff.value) return false
  const bp = props.edgeBreakpoint ? BREAKPOINT_PX[props.edgeBreakpoint] : null
  return bp === null || edgeWindow().innerWidth < bp
}

let track: { id: number; session: DragSession | null; x: number; y: number; time: number } | null = null
/*
 * `anywhere`: when the page last scrolled. A pan that starts while it is still
 * moving (momentum), or during which it moves, is a scroll and never a pull.
 */
const SCROLL_REST_MS = 120
let scrolledAt = -Infinity
const onAnyScroll = (e: Event) => (scrolledAt = e.timeStamp)

/* Something under the finger that moves sideways itself wins over an `anywhere` pull. */
function claimsSideways(target: EventTarget | null): boolean {
  let el = isElement(target) ? target : null
  const body = el?.ownerDocument.body
  while (el && el !== body) {
    if (el.closest(EDGE_IGNORE) === el || el.getAttribute("role") === "slider") return true
    const style = nodeWindow(el).getComputedStyle(el)
    if (ownsSideways(style.touchAction)) return true
    if (el.scrollWidth > el.clientWidth && (style.overflowX === "auto" || style.overflowX === "scroll")) return true
    el = el.parentElement
  }
  return false
}

/* The system's gesture strip along the drawer's edge, px. */
function gestureInset(): number {
  const root = edgeWindow().document.documentElement
  const style = edgeWindow().getComputedStyle(root)
  return cssPx(style.getPropertyValue(dir.value === "right" ? "--lp-gesture-inset-right" : "--lp-gesture-inset-left"), Number.parseFloat(style.fontSize) || 16)
}
const owner = Symbol("edge-pull")

// A horizontally scrollable ancestor that can still move the way the finger
// goes (a carousel, a wide table) keeps the gesture: the pull only claims
// what nothing under the finger wants. `towardOpen` is the opening direction.
function scrollsWithPull(target: EventTarget | null, towardOpen: boolean): boolean {
  let el = isElement(target) ? target : null
  const right = (dir.value === "left") === towardOpen
  const body = el?.ownerDocument.body
  while (el && el !== body) {
    if (el.closest(EDGE_IGNORE) === el) return true
    if (el.scrollWidth > el.clientWidth) {
      const overflow = nodeWindow(el).getComputedStyle(el).overflowX
      if (overflow === "auto" || overflow === "scroll") {
        if (right ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth) return true
      }
    }
    el = el.parentElement
  }
  return false
}

/** Px from the drawer's edge of the screen, inward. */
function inward(x: number): number {
  return dir.value === "right" ? edgeWindow().innerWidth - x : x
}
/** A movement or velocity along x, positive toward opening. */
const opening = (x: number) => (dir.value === "right" ? -x : x)

function onTouchStart(e: TouchEvent) {
  if (track) dropTrack()
  if (e.touches.length !== 1 || !edgeEnabled() || anyModalOpen() || edgeOwner.value) return
  const t = e.touches[0]!
  if (!pullStarts(props.pullFrom, inward(t.clientX), props.edgeSize, gestureInset())) return
  const start = { id: t.identifier, x: t.clientX, y: t.clientY, time: e.timeStamp }
  if (props.pullFrom === "anywhere") {
    if (e.timeStamp - scrolledAt < SCROLL_REST_MS || claimsSideways(e.target)) return
    track = { ...start, session: null }
    return
  }
  if (scrollsWithPull(e.target, true)) return
  track = { ...start, session: createDragSession({ x: t.clientX, y: t.clientY }, e.timeStamp, { slop: TOUCH_SLOP, axis: "x" }) }
}

function onTouchMove(e: TouchEvent) {
  if (!track) return
  const t = Array.from(e.changedTouches).find((x) => x.identifier === track!.id)
  if (!t) return
  // `anywhere`: the session starts once the pan is clearly sideways, from where the finger came down.
  if (!track.session) {
    const lock = scrolledAt > track.time ? "reject" : anywhereLock({ x: t.clientX - track.x, y: t.clientY - track.y })
    if (lock === "reject") return dropTrack()
    if (lock === "wait") return
    track.session = createDragSession({ x: track.x, y: track.y }, track.time, { slop: 0 })
  }
  const frame = track.session.move({ x: t.clientX, y: t.clientY }, e.timeStamp)
  if (frame.phase === "rejected" || (frame.first && opening(frame.movement.x) <= 0)) {
    dropTrack()
    return
  }
  if (frame.phase !== "drag") return
  if (frame.first) {
    if (edgeOwner.value && edgeOwner.value !== owner) {
      track = null
      return
    }
    edgeOwner.value = owner
    peeking.value = true
  }
  if (e.cancelable) e.preventDefault()
  // From the edge the panel's edge is under the finger; from anywhere it follows the finger's travel.
  const reach = props.pullFrom === "anywhere" ? opening(frame.movement.x) : inward(t.clientX)
  peek.value = clamp(reach / panelPx(), 0, 1)
}

function dropTrack() {
  track = null
  if (edgeOwner.value === owner) edgeOwner.value = null
}

// The system took the touch (a gesture, a dialog): the pull did not finish, so
// it never opens the drawer, however far it had come.
function cancelPull() {
  if (!track) return
  dropTrack()
  peeking.value = false
  peek.value = 0
}

function settle(e: TouchEvent) {
  const t = track && Array.from(e.changedTouches).find((x) => x.identifier === track!.id)
  const end = track?.session && t ? track.session.end({ x: t.clientX, y: t.clientY }, e.timeStamp) : null
  dropTrack()
  if (!peeking.value) return
  peeking.value = false
  const size = panelPx()
  const opens = !!end && shouldDismiss({ offset: peek.value * size, velocity: opening(end.velocity.x), size, ratio: props.edgeOpenThreshold })
  if (opens) {
    peek.value = 1
    handingOff.value = true
    skipOpenSlide.value = true
    timers.push(
      window.setTimeout(() => {
        emit("update:open", true)
        timers.push(
          window.setTimeout(() => {
            handingOff.value = false
            peek.value = 0
          }, 60),
        )
      }, prefersReducedMotion() ? 0 : 180),
    )
  } else {
    peek.value = 0
  }
}

// How far the open panel has been swiped toward closing, in px (negative is a
// pull the other way, which only gives a little). Drives the panel and scrim.
const shut = ref(0)
const shutting = ref(false)
const closeSwipe = {
  pointerTypes: ["touch", "pen"] as const,
  axis: "x" as const,
  ignore: EDGE_IGNORE,
  enabled: () => !!props.open && isHorizontal.value && props.dismissible && !guarded.value && !handingOff.value,
  onPress: (e: PointerEvent) => !scrollsWithPull(e.target, false),
  onDragStart: () => (shutting.value = true),
  onDrag: ({ movement }: GestureState) => {
    const toward = -opening(movement.x)
    shut.value = toward >= 0 ? toward : rubberBand(toward, panelPx(), 0.2)
  },
  onDragEnd: ({ velocity, cancelled }: GestureEnd) => {
    shutting.value = false
    const size = panelPx()
    if (!cancelled && shouldDismiss({ offset: shut.value, velocity: -opening(velocity.x), size, ratio: props.closeThreshold ?? 0.25 })) {
      emit("update:open", false)
      return
    }
    shut.value = 0
  },
}
// vaul drags a top or bottom sheet itself, but its release is not one rule:
// it judges a flick by the average speed since the press, so a drag that
// rested and then flicked sprang back; it skips the release when it thinks
// the content under the finger scrolls, leaving the sheet where the finger
// let go (a slow drag on the body on Android); and a touch the browser
// cancels never reaches it. The kit follows the same pointer and decides
// every release itself from how far the sheet moved and how fast the finger
// was going as it let go: past `closeThreshold` or flung, it closes;
// otherwise it ends fully open, whatever vaul did.
const SHEET_SETTLE = "transform 0.5s cubic-bezier(0.32, 0.72, 0, 1)"
const SHEET_SETTLED_MS = 700
const sheetSpeed = createVelocityTracker()
let sheetDrag: { id: number; from: number; y: number; target: EventTarget | null } | null = null
function sheetShift(panel: HTMLElement): number {
  const transform = nodeWindow(panel).getComputedStyle(panel).transform
  if (!transform || transform === "none") return 0
  return new (nodeWindow(panel).DOMMatrixReadOnly)(transform).m42
}
function settleSheet(event: PointerEvent, cancelled: boolean) {
  const drag = sheetDrag
  if (!drag || drag.id !== event.pointerId) return
  sheetDrag = null
  const panel = contentRef.value?.$el
  if (!panel || !isSheet.value) return
  const shift = sheetShift(panel)
  if (!panel.classList.contains("vaul-dragging") && Math.abs(shift) <= 0.5) return
  const finger = cancelled ? drag.y : event.clientY
  const to = Math.abs(shift) > 0.5 ? drag.from + shift : finger
  const size = panel.getBoundingClientRect().height
  const velocity = sheetSpeed.velocity(event.timeStamp).y
  const closes = props.dismissible && !guarded.value && sheetCloses({ direction: dir.value as "top" | "bottom", from: drag.from, to, velocity, size, ratio: props.closeThreshold })
  if (closes) emit("update:open", false)
  const view = nodeWindow(panel)
  if (cancelled && isElement(drag.target)) {
    drag.target.dispatchEvent(new view.PointerEvent("pointerup", { bubbles: true, clientX: event.clientX, clientY: finger, pointerId: event.pointerId, pointerType: event.pointerType }))
  }
  if (closes) return
  const settle = (unless: () => boolean) => {
    if (sheetDrag || panel.dataset.state !== "open" || unless() || Math.abs(sheetShift(panel)) <= 0.5) return
    panel.classList.remove("vaul-dragging")
    panel.style.transition = SHEET_SETTLE
    panel.style.transform = "translate3d(0, 0, 0)"
  }
  view.setTimeout(() => settle(() => panel.style.transition.includes("transform")))
  view.setTimeout(() => settle(() => false), SHEET_SETTLED_MS)
}
const sheetRelease = {
  onPointerdownCapture(event: PointerEvent) {
    sheetDrag = null
    if (!isSheet.value || props.snapPoints?.length || !event.isPrimary) return
    sheetSpeed.reset()
    sheetSpeed.add({ x: event.clientX, y: event.clientY }, event.timeStamp)
    sheetDrag = { id: event.pointerId, from: event.clientY, y: event.clientY, target: event.target }
  },
  onPointermoveCapture(event: PointerEvent) {
    if (sheetDrag?.id !== event.pointerId) return
    sheetDrag.y = event.clientY
    sheetSpeed.add({ x: event.clientX, y: event.clientY }, event.timeStamp)
  },
  onPointerupCapture: (event: PointerEvent) => settleSheet(event, false),
  onPointercancelCapture: (event: PointerEvent) => settleSheet(event, true),
}

// Bound as attributes: they fall through to the panel and scrim elements,
// which reka renders through a presence wrapper with no element of its own.
const panelSwipe = createGesture(closeSwipe)
const scrimSwipe = createGesture(closeSwipe)
onBeforeUnmount(() => {
  panelSwipe.dispose()
  scrimSwipe.dispose()
})

// The panel and scrim during a swipe: the panel's edge stays under the finger
// and the scrim lightens with it. On release vaul's own transition springs it
// back, and its close keyframes run from wherever the finger left it.
const shutStyle = computed(() => {
  if (!shut.value && !shutting.value) return undefined
  const px = dir.value === "right" ? shut.value : -shut.value
  return { transform: `translate3d(${px}px, 0, 0)`, transition: shutting.value ? "none" : undefined }
})
const scrimStyle = computed(() => {
  if (!shut.value && !shutting.value) return undefined
  return { opacity: clamp(1 - shut.value / Math.max(1, panelPx()), 0, 1), transition: shutting.value ? "none" : "opacity 0.5s cubic-bezier(0.32, 0.72, 0, 1)" }
})
const timers: number[] = []
onBeforeUnmount(() => {
  for (const id of timers) window.clearTimeout(id)
  if (edgeOwner.value === owner) edgeOwner.value = null
})

function onTouchEnd(e: TouchEvent) {
  if (track && !Array.from(e.changedTouches).some((x) => x.identifier === track!.id)) return
  settle(e)
}

if (typeof document !== "undefined") {
  watch(
    () => (pulls.value && isHorizontal.value ? viewDocument(view.value) : null),
    (on, _, onCleanup) => {
      if (!on) return
      const doc = viewDocument(view.value)
      // Capture phase, so a control that stops its own touches still lets the
      // pull see where the finger went.
      const passive = { passive: true, capture: true }
      doc.addEventListener("touchstart", onTouchStart, passive)
      doc.addEventListener("touchmove", onTouchMove, { passive: false, capture: true })
      doc.addEventListener("touchend", onTouchEnd, passive)
      doc.addEventListener("touchcancel", cancelPull, passive)
      doc.addEventListener("scroll", onAnyScroll, passive)
      onCleanup(() => {
        doc.removeEventListener("touchstart", onTouchStart, true)
        doc.removeEventListener("touchmove", onTouchMove, true)
        doc.removeEventListener("touchend", onTouchEnd, true)
        doc.removeEventListener("touchcancel", cancelPull, true)
        doc.removeEventListener("scroll", onAnyScroll, true)
        cancelPull()
      })
    },
    { immediate: true },
  )
}

// The preview panel slides with the finger: translate from fully-off (100%)
// toward 0 as peek → 1. Kept visible through the hand-off so the real drawer
// can appear underneath without a flash.
const previewStyle = computed(() => {
  if (!pulls.value || (props.open && !handingOff.value)) return { display: "none" }
  const off = (1 - peek.value) * 100
  const axis = dir.value === "right" ? off : -off
  return {
    transform: `translateX(${axis}%)`,
    transition: peeking.value || prefersReducedMotion() ? "none" : "transform 0.18s cubic-bezier(0.32, 0.72, 0, 1)",
    pointerEvents: "none" as const,
  }
})

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()
</script>

<template>
  <!-- Edge-drag-to-open: a finger-following preview of the panel (with its
       real content, inert) and a scrim that darkens with the pull. Nothing
       overlays the screen edge, so taps there reach the page. -->
  <template v-if="pulls && isHorizontal">
    <div
      v-show="peeking || peek > 0"
      class="lp-scrim pointer-events-none fixed inset-0"
      :class="{ 'lp-scrim--light': frosted, 'lp-scrim--nested': layer.nested, 'lp-scrim--covered': layer.covered }"
      :style="{ zIndex: layer.scrim, opacity: peek, transition: peeking || prefersReducedMotion() ? 'none' : 'opacity 0.18s ease-out' }"
    />
    <div
      v-show="peeking || peek > 0"
      :class="contentClass"
      :style="[sizeStyle, previewStyle, { zIndex: layer.panel }]"
      aria-hidden="true"
      inert
    >
      <header v-if="hasHeader" class="flex items-start justify-between gap-4" :class="headerClass">
        <span class="text-base font-semibold text-ink">{{ title }}</span>
      </header>
      <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" :class="padClass">
        <slot v-if="peeking || peek > 0" />
      </div>
    </div>
  </template>

  <DrawerRoot
    :open="open"
    :direction="dir"
    :dismissible="dismissible && !guarded"
    :snap-points="snapPoints"
    :handle-only="handleOnly || isHorizontal"
    :should-scale-background="scaleBackground"
    :close-threshold="closeThreshold ?? SHEET_CLOSE_RATIO"
    @update:open="(v: boolean) => emit('update:open', v)"
  >
    <DrawerPortal :to="portalTo">
      <DrawerOverlay
        v-bind="scrimSwipe.handlers"
        :style="[{ zIndex: layer.scrim }, scrimStyle]"
        @click="guarded && requestClose()"
        class="lp-scrim fixed inset-0 z-(--z-overlay) touch-none"
        :class="{ [SCRIM_MOTION]: true, 'lp-scrim--light': frosted, 'lp-scrim--nested': layer.nested, 'lp-scrim--covered': layer.covered }"
      />
      <DrawerContent
        @interact-outside="guardOutside"
        @escape-key-down="guardOutside"
        @open-auto-focus="dialogFocus.onOpenAutoFocus"
        @close-auto-focus="dialogFocus.onCloseAutoFocus"
        @keydown="dialogFocus.onKeydown"
        ref="contentRef"
        v-bind="{ ...panelAttrs, ...(description || $slots.description ? {} : { 'aria-describedby': undefined }), ...panelSwipe.handlers, ...sheetRelease }"
        :class="panelClass"
        data-lp-drawer
        data-part="panel"
        :style="[sizeStyle, { zIndex: layer.panel }, shutStyle, attrs.style as never]"
        :data-vaul-animate="handingOff || skipOpenSlide ? 'false' : undefined"
        @keydown.escape="guardEscape"
      >
        <!-- Resize grip on the inner edge (horizontal drawers). data-vaul-no-drag
             so grabbing it resizes the panel instead of starting a vaul drag. -->
        <div
          v-if="resizable && isHorizontal && !full"
          data-vaul-no-drag
          class="group/resize absolute inset-y-0 z-10 w-1.5 cursor-ew-resize"
          :class="dir === 'right' ? 'left-0' : 'right-0'"
          @pointerdown="startResize"
        >
          <!-- Seen only on hover: at rest the panel's own border is the edge.
               A line of its own there ran straight past the rounded corners,
               which the border follows. It stops where they begin. -->
          <span
            class="absolute inset-y-[var(--radius-card)] w-px bg-transparent transition-colors group-hover/resize:bg-brand"
            :class="dir === 'right' ? 'left-0' : 'right-0'"
          />
        </div>

        <DrawerTitle v-if="!(title || $slots.title) && ariaLabel" class="sr-only">{{ ariaLabel }}</DrawerTitle>

        <!-- Drag handle: a pill the user grabs; vaul wires the drag to it.
             It folds away and back when `handle` is switched; flow-root keeps
             its margins inside the fold, so nothing jumps when it ends. -->
        <LpCollapse :open="showHandle" class="flow-root shrink-0">
          <DrawerHandle :class="ui.handle" data-part="handle" />
        </LpCollapse>

        <header v-if="hasHeader" :class="ui.header" data-part="header">
          <!-- #header replaces the title block; the close button stays beside it. -->
          <slot name="header" :close="requestClose" :title-component="DrawerTitle" :description-component="DrawerDescription">
          <div class="flex flex-col gap-1">
            <DrawerTitle :class="ui.title" data-part="title">
              <slot name="title">{{ title }}</slot>
            </DrawerTitle>
            <DrawerDescription v-if="description || $slots.description" :class="ui.description" data-part="description">
              <slot name="description">{{ description }}</slot>
            </DrawerDescription>
          </div>
          </slot>
          <DrawerClose
            v-if="closable"
            data-lp-dialog-close
            :class="ui.close"
            data-part="close"
            :aria-label="text.close"
            @click.capture="guardClose"
          >
            <LpIcon
              name="lucide:x"
              :size="18"
              :class="CLOSE_ICON"
            />
          </DrawerClose>
        </header>

        <!-- Body scrolls via LpScrollArea's overlay bar. The wrapper keeps the
             no-drag wiring on the OUTER element so vaul still sees one content
             container (overlay scroll lives one level in); padding moves to the
             scroll content so the bar floats at the panel edge. -->
        <!-- select-text (arbitrary + important): vaul injects a global
             `[data-vaul-drawer]{user-select:none}` rule for pointer devices to
             stop a swipe-drag from selecting text. That also kills legitimate
             selection/Ctrl+C in the body (e.g. log lines), so we override it back
             to selectable here. Drag-to-dismiss still starts on the handle/header
             and empty space, not on this text. -->
        <div
          v-no-drag-controls="noDragControls"
          class="flex min-h-0 min-w-0 flex-1 flex-col [-webkit-user-select:text]! [user-select:text]!"
          :class="isHorizontal ? '[&_[data-reka-scroll-area-viewport]]:touch-pan-y' : undefined"
          :data-vaul-no-drag="noDragContent || full ? '' : undefined"
        >
          <!-- min-w-0 on the body + scroll content so a wide child (e.g. a log
               viewer's min-w-max rows with wrap off) scrolls INSIDE itself
               instead of stretching the whole panel into a horizontal scroll. -->
          <div v-if="fill" :class="mergeClass('flex min-h-0 min-w-0 flex-1 flex-col', ui.body)" data-part="body">
            <LpDraftNotice v-if="draft" :draft="draft" class="shrink-0" /><slot :close="requestClose" />
          </div>
          <LpScrollArea v-else class="min-h-0 min-w-0 flex-1" content-class="min-w-0">
            <div :class="ui.body" data-part="body"><LpDraftNotice v-if="draft" :draft="draft" class="shrink-0" /><slot :close="requestClose" /></div>
          </LpScrollArea>
        </div>

        <footer v-if="$slots.footer" :class="ui.footer" data-part="footer">
          <slot name="footer" :close="requestClose" />
        </footer>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
