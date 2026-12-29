<script lang="ts">
/** The lightbox's parts, for its `ui` prop, `lpConfig({ ui: { lightbox } })` and `[data-part]` CSS. */
export type LightboxPart =
  | "overlay" | "panel" | "toolbar" | "counter" | "actions" | "button" | "stage" | "arrow" | "image" | "video"
  | "notice" | "reveal" | "loader" | "footer" | "caption" | "title" | "description" | "strip" | "thumb" | "thumbImage"
</script>

<script setup lang="ts">
import { useSound } from "../sound/useSound"
import { matchesCombo } from "../composables/useHotkeys"
import { useModelOverlayHistory, type OverlayHistoryMode } from "../composables/useOverlayHistory"
/*
 * Full-screen image viewer — the Discord-style lightbox: click a thumbnail, the
 * image fills the screen, arrows step through the set, the wheel zooms toward
 * the cursor over the picture and pages through the set off it, dragging pans,
 * and the backdrop or Esc closes it.
 *
 * Built on reka's Dialog so focus trapping, Esc and scroll locking come from the
 * same primitive the rest of the kit's overlays use. The zoom/pan maths lives in
 * useZoomPan — this component is the shell: chrome, keyboard map, filmstrip and
 * the swipe-to-navigate gesture.
 *
 * Controlled via v-model:open and v-model:index, so the caller owns which image
 * is showing and can drive it from a grid, a route or a keyboard shortcut.
 */
import { clamp } from "../composables/clamp"
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui"
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useZoomPan } from "../composables/useZoomPan"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpScrollStrip from "./LpScrollStrip.vue"
import LpCollapse from "./LpCollapse.vue"
import { createDragSession, slopFor, type DragSession } from "../composables/gesture"
import { clickLink } from "./exportData"
import { fileNameOf, isVideoItem, type LightboxItem } from "./lightbox"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { extrasFor, joinMenus, type MenuExtras } from "./menuItems"
import LpCopyButton from "./LpCopyButton.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import LpVideoPlayer from "./LpVideoPlayer.vue"
import VideoThumb from "./VideoThumb.vue"
import { useModalLayer } from "./modalDepth"
import { inTextField } from "../composables/textEntry"
import { nodeWindow, useOutsideGuard, usePortalTarget, useView, viewDocument } from "../composables/useView"

export type LightboxLabels = {
  viewer: string
  /** `{index}` and `{total}` are filled in. */
  position: string
  previous: string
  next: string
  zoomIn: string
  zoomOut: string
  rotate: string
  copy: string
  download: string
  close: string
  failed: string
  spoiler: string
  reveal: string
}

const props = withDefaults(
  defineProps<{
    /**
     * Browser Back closes it, and opening it adds a history entry. Unset
     * follows `provideOverlayHistory` (off without one); `"reopen"` also opens
     * it again on Forward; `false` keeps it out of history.
     */
    history?: OverlayHistoryMode
    open?: boolean
    /** Images to page through. */
    items: LightboxItem[]
    /** Index of the visible image (v-model:index). */
    index?: number
    /** Thumbnail strip along the bottom. Defaults on when there's more than one. */
    filmstrip?: boolean
    /** Show the rotate control. */
    rotatable?: boolean
    /** Show the download control. */
    downloadable?: boolean
    /** Show "copy image" — needs a same-origin or CORS-readable source. */
    copyable?: boolean
    /** Wrap from the last image back to the first. */
    loop?: boolean
    /** Largest zoom level. */
    maxZoom?: number
    labels?: Partial<LightboxLabels>
    /**
     * Classes per part: overlay (the backdrop), panel (the full-screen
     * dialog), toolbar (the bar on top), counter (position and zoom), actions
     * (the buttons' group), button (a toolbar button), stage (the picture's
     * area), arrow (previous / next), image, video (the player's frame),
     * notice (the failed or spoiler message), reveal (its show button), loader,
     * footer (caption and filmstrip), caption, title, description, strip (the
     * filmstrip's row), thumb (a thumbnail button), thumbImage.
     */
    ui?: UiOverrides<LightboxPart>
    /**
     * The right-click menu over the viewer (also Shift+F10 / the menu key),
     * headed by the image: Copy image, Copy link, Download (with
     * `downloadable`), Open original, Close. A covered spoiler offers only
     * Close. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the viewer's: a list, or a function of the image shown. */
    menuItems?: MenuExtras<LightboxItem>
  }>(),
  {
    history: undefined,
    open: false,
    index: 0,
    filmstrip: undefined,
    rotatable: true,
    downloadable: true,
    copyable: false,
    loop: true,
    maxZoom: 8,
    menu: true,
  },
)

const emit = defineEmits<{
  (e: "update:open", value: boolean): void
  (e: "update:index", value: number): void
  /** The visible image changed (after clamping/looping). */
  (e: "change", index: number, item: LightboxItem): void
  (e: "download", item: LightboxItem): void
  /** Copy finished — `false` when the browser refused (tainted/cross-origin). */
  (e: "copy", item: LightboxItem, ok: boolean): void
}>()

useModelOverlayHistory({
  mode: () => props.history,
  open: () => !!props.open,
  setOpen: (open) => emit("update:open", open),
  allowClose: async () => true,
})

const text = useLabels<LightboxLabels>(
  "lightbox",
  {
    viewer: "Image viewer",
    position: "Image {index} of {total}",
    previous: "Previous image",
    next: "Next image",
    zoomIn: "Zoom in (+)",
    zoomOut: "Zoom out (−)",
    rotate: "Rotate (R)",
    copy: "Copy image",
    download: "Download",
    close: "Close (Esc)",
    failed: "This image couldn't be loaded.",
    spoiler: "Spoiler",
    reveal: "Show image",
  },
  () => props.labels,
)

const position = (i: number) =>
  text.value.position.replace("{index}", String(i + 1)).replace("{total}", String(props.items.length))

const contentRef = ref<{ $el: HTMLElement } | null>(null)
const { claim, release, layer } = useModalLayer({ element: () => contentRef.value?.$el })
watch(() => props.open, (open) => (open ? claim() : release()), { immediate: true })
// Opens and closes with the sound LpModal and LpDrawer make.
const sound = useSound()
watch(() => props.open, (open, was) => {
  if (open || was) sound.play(open ? "open" : "close")
})
onBeforeUnmount(release)

defineSlots<{
  /** Replace the caption block under the image. */
  caption(props: { item: LightboxItem; index: number; total: number }): unknown
  /**
   * Another player for a video item: an embed, the app's own. Fill the box;
   * it unmounts when the viewer pages on.
   */
  video(props: { item: LightboxItem; index: number }): unknown
  /** Extra controls in the toolbar, before the close button. */
  actions(props: { item: LightboxItem; index: number }): unknown
}>()

const zoom = useZoomPan({ max: () => props.maxZoom })

// `zoom` is a plain object, so its refs don't unwrap in the template — surface
// the two the chrome reads as computeds rather than writing `.value` in markup.
const scale = computed(() => zoom.scale.value)
const isZoomed = computed(() => zoom.zoomed.value)
const isPanning = computed(() => zoom.panning.value)

// Works with and without v-model:index: the prop seeds and steers it, paging
// moves it locally and reports the move.
const shown = ref(props.index)
watch(() => props.index, (i) => (shown.value = i))
const current = computed(() => clamp(shown.value, 0, Math.max(props.items.length - 1, 0)))
const item = computed<LightboxItem | undefined>(() => props.items[current.value])
const total = computed(() => props.items.length)
const showStrip = computed(() => props.filmstrip ?? total.value > 1)

/*
 * A video item plays in LpVideoPlayer on the stage. The picture's own tools
 * (zoom, pan, rotation) are left out for it, its keys and drags stay its own
 * while it has them, and it stops when it is paged past or the viewer closes:
 * the player is keyed on the item, so leaving unmounts it and its stream.
 */
const isVideo = computed(() => !!item.value && isVideoItem(item.value))
const player = ref<InstanceType<typeof LpVideoPlayer> | null>(null)
const inPlayer = (target: EventTarget | null) => !!(target as Element | null)?.closest?.("[data-lp-video-frame]")

const rotation = ref(0)
const loading = ref(false)
const failed = ref(false)
const viewport = ref<HTMLElement | null>(null)
const stageImage = ref<HTMLImageElement | null>(null)
const stripEl = ref<InstanceType<typeof LpScrollStrip> | null>(null)

watch(viewport, (el) => zoom.setViewport(el))

// Which way the last navigation went, so the incoming frame slides in from the
// side it travelled from instead of always drifting the same direction.
const direction = ref<1 | -1>(1)

function go(next: number) {
  if (!total.value) return
  const wrapped = props.loop
    ? (next + total.value) % total.value
    : clamp(next, 0, total.value - 1)
  if (wrapped === current.value) return
  // Compare against the raw target, not the wrapped one: stepping past the last
  // image is still "forward" even though the index jumps back to 0.
  direction.value = next > current.value ? 1 : -1
  shown.value = wrapped
  emit("update:index", wrapped)
  emit("change", wrapped, props.items[wrapped])
}

const canPrev = computed(() => total.value > 1 && (props.loop || current.value > 0))
const canNext = computed(() => total.value > 1 && (props.loop || current.value < total.value - 1))

/*
 * Wheel over the PICTURE zooms; wheel anywhere else in the stage pages.
 *
 * The stage is mostly empty space — an image is letterboxed inside it, so the
 * bands above and below a wide photo are a large part of what the pointer is
 * actually over. Zooming there is a gesture aimed at nothing, while paging is
 * what a set of images invites. Over the image itself the old behaviour stands:
 * that is where "look closer" is unambiguous.
 *
 * A zoomed-in image is the exception. Once it is scaled up, the wheel is the
 * only way back out, and the picture no longer fits its own box — so while
 * zoomed, the whole stage zooms rather than stranding the viewer at 4x if they
 * drift off the edge.
 */
const wheelAccum = ref(0)
let wheelTimer: ReturnType<typeof setTimeout> | undefined

/* A mouse notch arrives as one large delta; a trackpad sends a stream of small
 * ones. Stepping per event would fling a flick through the whole set, so the
 * deltas accumulate and a step is taken per threshold's worth of travel. */
const WHEEL_STEP = 60

function onStageWheel(e: WheelEvent) {
  const overImage = !isVideo.value && (e.target as HTMLElement | null)?.closest("[data-lightbox-image]")
  if (overImage || isZoomed.value) {
    zoom.onWheel(e)
    return
  }
  if (total.value < 2) return

  // The stage does not scroll, so this only stops the PAGE behind the dialog
  // from taking the gesture.
  e.preventDefault()

  wheelAccum.value += e.deltaY
  // Idle between gestures clears the remainder: a half-step left over from one
  // flick must not add itself to the next one minutes later.
  clearTimeout(wheelTimer)
  wheelTimer = setTimeout(() => (wheelAccum.value = 0), 200)

  while (Math.abs(wheelAccum.value) >= WHEEL_STEP) {
    const dir = wheelAccum.value > 0 ? 1 : -1
    wheelAccum.value -= dir * WHEEL_STEP
    if (dir > 0 ? !canNext.value : !canPrev.value) {
      wheelAccum.value = 0
      break
    }
    go(current.value + dir)
  }
}

// Reset the view whenever the image changes — carrying a 4x zoom onto the next
// picture means landing on a random crop of it.
watch(
  () => [current.value, props.open, item.value?.src] as const,
  () => {
    zoom.reset()
    rotation.value = 0
    failed.value = false
    loading.value = !isVideo.value
    if (props.open) nextTick(scrollThumbIntoView)
  },
)

/*
 * An image paged past stays in flight after it leaves the DOM and still reports
 * here: only the one on stage may settle the spinner or the failed state.
 */
function imageSettled(event: Event, ok: boolean) {
  if (event.currentTarget !== stageImage.value) return
  loading.value = false
  if (!ok) failed.value = true
}

function scrollThumbIntoView() {
  const el = stripEl.value?.scroller?.querySelector<HTMLElement>(`[data-index="${current.value}"]`)
  stripEl.value?.reveal(el, { block: "center" })
}

function close() {
  emit("update:open", false)
}

/*
 * A spoiler stays covered until it is asked for, here as in the gallery: the
 * viewer is often opened straight from a link or a filmstrip, past whatever
 * cover the grid had.
 */
const revealed = ref<Set<number>>(new Set())
const covered = (i: number) => !!props.items[i]?.spoiler && !revealed.value.has(i)
function reveal(i: number) {
  revealed.value = new Set(revealed.value).add(i)
}
watch(
  () => props.open,
  (open) => {
    if (!open) revealed.value = new Set()
  },
)

/* Controls in the `actions` slot keep their own keys: a caret, a typed "r". */
const OWNS_KEYS =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='searchbox'], [role='combobox']"

function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
  if (inTextField(e.target, OWNS_KEYS)) return
  // A video plays on Space or K from anywhere in the viewer; with the player focused it answers that itself.
  if (isVideo.value && (e.key === " " || matchesCombo(e, "K")) && !inPlayer(e.target)) {
    e.preventDefault()
    player.value?.toggle()
    return
  }
  // The picture's tools, which a video does not have. R counts by its place, so it rotates on a Cyrillic layout too.
  if (matchesCombo(e, ["+", "=", "-", "0", "R"])) {
    if (isVideo.value) return
    if (matchesCombo(e, ["+", "="])) zoom.zoomBy(1.3)
    else if (matchesCombo(e, "-")) zoom.zoomBy(1 / 1.3)
    else if (matchesCombo(e, "0")) zoom.reset()
    else if (props.rotatable) rotate()
    else return
    e.preventDefault()
    return
  }
  switch (e.key) {
    case "ArrowRight":
      e.preventDefault()
      go(current.value + 1)
      break
    case "ArrowLeft":
      e.preventDefault()
      go(current.value - 1)
      break
    case "Home":
      e.preventDefault()
      go(0)
      break
    case "End":
      e.preventDefault()
      go(total.value - 1)
      break
  }
}

function rotate() {
  rotation.value = (rotation.value + 90) % 360
  zoom.reset()
}

// Swipe to page through, but only while the image is at fit scale — once zoomed
// a horizontal drag is a pan, and stealing it would make the image unreachable.
// The kit's drag session decides what a swipe is (far enough, or a flick, and
// mostly sideways), as for every other swipe in the kit.
let swipe: DragSession | null = null
// Fingers on the stage. A second one makes the gesture a pinch, and a pinch
// whose fingers part sideways is not a swipe: it zoomed and then paged away
// from what it zoomed into.
const fingers = new Set<number>()

function startSwipe(e: PointerEvent) {
  swipe = createDragSession({ x: e.clientX, y: e.clientY }, e.timeStamp, { slop: slopFor(e.pointerType), axis: "x" })
}

function onPointerDown(e: PointerEvent) {
  fingers.add(e.pointerId)
  if (fingers.size > 1) {
    swipe = null
    if (!isVideo.value) zoom.onPointerDown(e)
    return
  }
  if (isVideo.value) {
    // A drag on the player's bar is a seek or a volume change, never a page.
    if ((e.target as Element).closest?.("[data-lp-player-controls]")) swipe = null
    else startSwipe(e)
    return
  }
  zoom.onPointerDown(e)
  if (zoom.zoomed.value) swipe = null
  else startSwipe(e)
}

function onPointerMove(e: PointerEvent) {
  if (!isVideo.value) zoom.onPointerMove(e)
  if (swipe?.move({ x: e.clientX, y: e.clientY }, e.timeStamp).phase === "rejected") swipe = null
}

function onPointerCancel(e: PointerEvent) {
  fingers.delete(e.pointerId)
  swipe = null
  if (!isVideo.value) zoom.onPointerUp(e)
}

function onPointerUp(e: PointerEvent) {
  fingers.delete(e.pointerId)
  if (!isVideo.value) zoom.onPointerUp(e)
  const ended = swipe?.end({ x: e.clientX, y: e.clientY }, e.timeStamp, { axis: "x" })
  swipe = null
  if (ended?.swipe === "left") go(current.value + 1)
  else if (ended?.swipe === "right") go(current.value - 1)
}

function onDoubleClick(e: MouseEvent) {
  // On a video a double click is the player's: full screen.
  if (isVideo.value) return
  zoom.toggleZoom({ x: e.clientX, y: e.clientY })
}

/** Backdrop click closes; a click that ends a pan or lands on the image doesn't. */
function onViewportClick(e: MouseEvent) {
  if (zoom.zoomed.value) return
  if ((e.target as HTMLElement).closest("[data-lightbox-image]")) return
  close()
}

/*
 * The window the viewer opened in. Inside an LpFrame its location is
 * about:blank, which resolves nothing, so a relative source is read against the
 * document's base URL rather than the location.
 */
const view = useView()
const viewerDocument = () => viewDocument(view.value)
const viewerWindow = () => nodeWindow(viewerDocument())
const resolved = (src: string) => new URL(src, viewerDocument().baseURI)

function sameOrigin(src: string): boolean {
  try {
    const url = resolved(src)
    return url.protocol === "blob:" || url.protocol === "data:" || url.origin === new URL(viewerDocument().baseURI).origin
  } catch {
    return false
  }
}

function save(href: string, name: string, newTab = false) {
  clickLink(viewerDocument(), newTab ? { href, target: "_blank", rel: "noopener" } : { href, download: name })
}

/*
 * A cross-origin `download` attribute is ignored and the link just navigates,
 * which unloaded the whole app in favour of the image. Such a source is fetched
 * into a blob first; one that refuses CORS opens in a new tab instead.
 */
async function download() {
  const target = item.value
  if (!target) return
  emit("download", target)
  const name = fileNameOf(target)
  if (sameOrigin(target.src)) return save(target.src, name)
  try {
    const win = viewerWindow()
    const response = await win.fetch(resolved(target.src).href, { mode: "cors" })
    if (!response.ok) throw new Error(String(response.status))
    const url = win.URL.createObjectURL(await response.blob())
    save(url, name)
    win.setTimeout(() => win.URL.revokeObjectURL(url), 0)
  } catch {
    save(target.src, name, true)
  }
}

/*
 * The copy button (LpCopyButton) asks for the image when clicked: fetched then,
 * not for every image paged past, and reported against the item that was on
 * screen at the click even if the viewer pages on while it loads.
 */
let copyTarget: LightboxItem | undefined
async function imageToCopy(): Promise<Blob> {
  const target = (copyTarget = item.value)
  if (!target) throw new Error("No image")
  if (isVideo.value) {
    const frame = await player.value?.captureFrame()
    if (!frame) throw new Error("No frame")
    return frame
  }
  const win = viewerWindow()
  const response = await win.fetch(resolved(target.src).href)
  const blob = await response.blob()
  // Clipboard only takes PNG; re-encode anything else through a canvas.
  return blob.type === "image/png" ? blob : reencodeToPng(await win.createImageBitmap(blob))
}
function copyDone(ok: boolean) {
  const target = copyTarget
  copyTarget = undefined
  if (target) emit("copy", target, ok)
}

async function reencodeToPng(bitmap: ImageBitmap): Promise<Blob> {
  const canvas = viewerDocument().createElement("canvas")
  try {
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0)
  } finally {
    // Decoded pixels live outside the JS heap; a large image should not wait for GC.
    bitmap.close()
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/png"),
  )
}

/* The right-click menu, loaded on the first right-click: the image shown, or only Close over a covered one. */
const viewerMenu = useMenuHost(
  () => item.value ?? null,
  (items, shown) => {
    const l = items.labels.value
    const closeItem = { label: l.close, icon: "lucide:x", onSelect: close }
    if (covered(current.value)) return { title: text.value.spoiler, items: joinMenus([closeItem], extrasFor(props.menuItems, shown)) }
    const href = resolved(shown.src).href
    return {
      title: shown.title ?? position(current.value),
      subtitle: shown.description,
      items: joinMenus(
        [
          items.copyImageItem(imageToCopy, copyDone),
          { label: l.copyLink, icon: "lucide:link", onSelect: () => items.copyText(href) },
          ...(props.downloadable ? [{ label: l.download, icon: "lucide:download", onSelect: () => void download() }] : []),
          { label: l.openOriginal, icon: "lucide:external-link", onSelect: () => save(href, fileNameOf(shown), true) },
        ],
        [closeItem],
        extrasFor(props.menuItems, shown),
      ),
    }
  },
  { enabled: () => props.menu },
)

const imageStyle = computed(() => ({
  ...zoom.style.value,
  rotate: `${rotation.value}deg`,
  // Consumed by the lightbox-frame-in keyframe; negative when paging backwards.
  "--frame-from": `${direction.value * 24}px`,
}))

const BTN =
  "flex size-9 items-center justify-center rounded-control text-white/80 outline-none lp-state hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
/*
 * The arrows sit on a photograph, which is the hard surface to answer on: the
 * resting chrome is a dark translucent disc, and a hover that only deepens that
 * dark is a change from "nearly black" to "slightly more nearly black" over an
 * image that may itself be dark. Measured, the old step moved the fill from
 * 0.45 to 0.65 alpha and the disc by 5% of 44px — two pixels. It was doing
 * something, and it read as doing nothing.
 *
 * So the hover changes the QUALITY of the surface, not just its depth: the fill
 * goes lighter rather than darker, a hairline ring appears, the icon reaches
 * full white and the disc grows by a tenth. Pressing it dips back below resting
 * size, which is the part that makes a button feel connected to the click.
 */
const ARROW =
  "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-pill bg-black/45 text-white/75 ring-1 ring-white/0 outline-none backdrop-blur-sm lp-press hover:bg-white/20 hover:text-white hover:ring-white/30 hover:scale-110 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-0 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100"

const ui = useUi<LightboxPart>(
  "lightbox",
  () => ({
    overlay: "lp-scrim lp-scrim-motion fixed inset-0",
    panel: "fixed inset-x-0 top-(--lp-window-top) bottom-0 flex flex-col pt-[var(--lp-overlay-safe-top)] pr-[var(--lp-safe-right)] pb-[var(--lp-safe-bottom)] pl-[var(--lp-safe-left)] outline-none data-[state=open]:animate-[lightbox-in_var(--duration-medium)_var(--ease-emphasized)] data-[state=closed]:animate-[lightbox-out_140ms_cubic-bezier(0.4,0,1,1)] motion-reduce:animate-none",
    toolbar: "flex shrink-0 items-center gap-1 p-3 text-sm text-white/70 [--chrome-from:-8px] animate-[lightbox-chrome-in_var(--duration-medium)_var(--ease-emphasized)_60ms_both] motion-reduce:animate-none",
    counter: "px-2 tabular-nums",
    actions: "ml-auto flex items-center gap-1",
    button: BTN,
    stage: "relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden",
    arrow: ARROW,
    image: "max-h-full max-w-full select-none object-contain transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] animate-[lightbox-frame-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none motion-reduce:transition-none",
    video: "size-full px-14 py-2 animate-[lightbox-frame-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none max-sm:px-2",
    notice: "flex flex-col items-center gap-3",
    reveal: "rounded-control bg-white/15 px-3 py-1.5 text-sm text-white outline-none transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-ring",
    loader: "absolute text-[28px] text-white/50",
    footer: "shrink-0 p-3 pt-2 animate-[lightbox-chrome-in_var(--duration-medium)_var(--ease-emphasized)_60ms_both] motion-reduce:animate-none",
    caption: "mb-2 text-center",
    title: "truncate text-sm font-medium text-white",
    description: "truncate text-xs text-white/55",
    strip: "mx-auto flex w-max gap-2 p-1",
    thumb: "relative size-14 shrink-0 overflow-hidden rounded-control outline-none ring-2 lp-press hover:scale-105 focus-visible:ring-ring animate-[lightbox-chrome-in_var(--duration-medium)_var(--ease-emphasized)_both] [animation-delay:var(--thumb-delay)] motion-reduce:animate-none",
    thumbImage: "size-full object-cover",
  }),
  () => props.ui,
)

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard({ windowBar: true })
</script>

<template>
  <DialogRoot :open="open" @update:open="(v) => emit('update:open', v)">
    <DialogPortal :to="portalTo">
      <!-- Not `lp-scrim--nested` even over another layer: a lightbox wants its
           full dark backdrop around the picture, not the lighter nested tint.
           The blur is handed up the stack like every scrim's. -->
      <DialogOverlay
        :class="[ui.overlay, { 'lp-scrim--covered': layer.covered }]"
        data-part="overlay"
        :style="{ zIndex: layer.scrim }"
      />
      <DialogContent
        @interact-outside="guardOutside"
        @escape-key-down="guardOutside"
        ref="contentRef"
        :class="ui.panel"
        data-lp-lightbox
        data-part="panel"
        :style="{ zIndex: layer.panel }"
        @keydown="onKeydown"
        @contextmenu="viewerMenu.onContextMenu"
      >
        <LazyMenu v-if="viewerMenu.wanted.value" v-bind="viewerMenu.props" />
        <!-- reka wants both for a labelled dialog; the caption is the title. -->
        <DialogTitle class="sr-only">{{ item?.title ?? text.viewer }}</DialogTitle>
        <DialogDescription class="sr-only">
          {{ item?.description ?? position(current) }}
        </DialogDescription>

        <!-- Toolbar. Chrome drifts in from its own edge, slightly behind the
             image, so the picture is what arrives first. -->
        <div
          :class="ui.toolbar"
          data-part="toolbar"
        >
          <span v-if="total > 1" :class="ui.counter" data-part="counter">{{ current + 1 }} / {{ total }}</span>
          <span v-if="isZoomed" :class="ui.counter" data-part="counter">
            {{ Math.round(scale * 100) }}%
          </span>

          <div :class="ui.actions" data-part="actions">
            <slot name="actions" :item="item!" :index="current" />

            <button v-if="!isVideo" :class="ui.button" data-part="button" type="button" :title="text.zoomOut" @click="zoom.zoomBy(1 / 1.3)">
              <LpIcon name="lucide:zoom-out" :size="18" />
            </button>
            <button v-if="!isVideo" :class="ui.button" data-part="button" type="button" :title="text.zoomIn" @click="zoom.zoomBy(1.3)">
              <LpIcon name="lucide:zoom-in" :size="18" />
            </button>
            <button
              v-if="rotatable && !isVideo"
              :class="ui.button"
              data-part="button"
              type="button"
              :title="text.rotate"
              @click="rotate"
            >
              <LpIcon name="lucide:rotate-cw" :size="18" />
            </button>
            <LpCopyButton
              v-if="copyable"
              :value="imageToCopy"
              :icon-size="18"
              :class="ui.button"
              data-part="button"
              :labels="{ copy: text.copy }"
              @copied="copyDone(true)"
              @error="copyDone(false)"
            />
            <button
              v-if="downloadable"
              :class="ui.button"
              data-part="button"
              type="button"
              :title="text.download"
              @click="download"
            >
              <LpIcon name="lucide:download" :size="18" />
            </button>
            <button :class="ui.button" data-part="button" type="button" :title="text.close" @click="close">
              <LpIcon name="lucide:x" :size="20" />
            </button>
          </div>
        </div>

        <!-- Stage -->
        <div
          ref="viewport"
          data-part="stage"
          :class="[ui.stage, isPanning ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : '']"
          @wheel="onStageWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
          @dblclick="onDoubleClick"
          @click="onViewportClick"
        >
          <button
            :class="[ui.arrow, 'left-4']"
            data-part="arrow"
            type="button"
            :disabled="!canPrev"
            :aria-label="text.previous"
            @click.stop="go(current - 1)"
          >
            <LpIcon name="lucide:chevron-left" :size="24" />
          </button>

          <div
            v-if="failed"
            :class="[ui.notice, 'text-white/60']"
            data-part="notice"
          >
            <LpIcon name="lucide:image-off" :size="40" />
            <p class="text-sm">{{ text.failed }}</p>
          </div>
          <div
            v-else-if="item && covered(current)"
            :class="[ui.notice, 'text-white/70']"
            data-part="notice"
          >
            <LpIcon name="lucide:eye-off" :size="36" />
            <p class="text-sm font-medium">{{ text.spoiler }}</p>
            <button
              type="button"
              :class="ui.reveal"
              data-part="reveal"
              @click.stop="reveal(current)"
            >
              {{ text.reveal }}
            </button>
          </div>
          <!-- A video plays in the kit's player, fitted to the stage at its own
               proportions. Keyed like the image, so paging away unmounts it:
               it stops, and stops fetching. It starts on its own, the click or
               key that opened it being the go-ahead for sound. -->
          <div
            v-else-if="item && isVideo"
            :key="`${current}:${item.src}`"
            data-lightbox-image
            :class="ui.video"
            data-part="video"
            :style="{ '--frame-from': `${direction * 24}px` }"
          >
            <slot name="video" :item="item" :index="current">
              <LpVideoPlayer ref="player" fit autoplay :src="item.media ?? item.src" :poster="item.poster" :title="item.title ?? position(current)" />
            </slot>
          </div>
          <!-- Keyed on position and src so paging remounts the img and replays
               the slide, even between two items with the same source (whose
               load event would otherwise never fire, leaving the spinner up). -->
          <img
            v-else-if="item"
            :key="`${current}:${item.src}`"
            ref="stageImage"
            data-lightbox-image
            :src="item.src"
            :alt="item.title ?? ''"
            :class="ui.image"
            data-part="image"
            :style="imageStyle"
            draggable="false"
            @load="imageSettled($event, true)"
            @error="imageSettled($event, false)"
          />

          <!-- Mounted throughout and driven by `active`, so a cached image that
               loads at once shows no spinner and a slow one keeps it long
               enough not to blink. -->
          <LpLoader
            :active="loading && !failed && !covered(current)"
            size="inline"
            :class="ui.loader"
            data-part="loader"
          />

          <button
            :class="[ui.arrow, 'right-4']"
            data-part="arrow"
            type="button"
            :disabled="!canNext"
            :aria-label="text.next"
            @click.stop="go(current + 1)"
          >
            <LpIcon name="lucide:chevron-right" :size="24" />
          </button>
        </div>

        <!-- Caption + filmstrip -->
        <div
          :class="ui.footer"
          data-part="footer"
        >
          <slot name="caption" :item="item!" :index="current" :total="total">
            <div v-if="item?.title || item?.description" :class="ui.caption" data-part="caption">
              <p v-if="item.title" :class="ui.title" data-part="title">
                {{ item.title }}
              </p>
              <p v-if="item.description" :class="ui.description" data-part="description">
                {{ item.description }}
              </p>
            </div>
          </slot>

          <!-- The filmstrip folds away and back when `filmstrip` is switched. -->
          <LpCollapse :open="showStrip && total > 1">
          <LpScrollStrip
            ref="stripEl"
            :buttons="false"
          >
            <div :class="ui.strip" data-part="strip">
            <button
              v-for="(entry, i) in items"
              :key="entry.src + i"
              :data-index="i"
              type="button"
              :style="{ '--thumb-delay': `${Math.min(i * 30, 240)}ms` }"
              data-part="thumb"
              :class="[ui.thumb, i === current ? 'opacity-100 ring-brand' : 'opacity-45 ring-transparent hover:opacity-80']"
              :aria-label="entry.title ?? position(i)"
              @click="go(i)"
            >
              <VideoThumb
                v-if="isVideoItem(entry)"
                :item="entry"
                compact
                alt=""
                :media-class="covered(i) ? 'scale-110 blur-md' : undefined"
              />
              <img
                v-else
                :src="entry.thumb ?? entry.src"
                alt=""
                :class="[ui.thumbImage, covered(i) ? 'scale-110 blur-md' : '']"
                data-part="thumbImage"
                draggable="false"
              />
            </button>
            </div>
          </LpScrollStrip>
          </LpCollapse>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
