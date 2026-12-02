<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The image editor's parts, for its `ui` prop, `lpConfig({ ui: { imageEditor } })` and `[data-part]` CSS. */
export type ImageEditorPart = "root" | "viewport" | "image" | "failure" | "grid" | "cell" | "toolbar" | "group" | "zoom" | "reset"
</script>

<script setup lang="ts">
/*
 * Straighten-and-crop for a picture on its way to being uploaded.
 *
 * Not a photo editor. The three things a camera gets wrong on the way into a
 * record are the only things here: the phone was held sideways, the label is
 * a third of the frame, and the shot is off by a couple of degrees. Anything
 * beyond that belongs in a program made for it.
 *
 * The result comes back as a Blob, so the caller uploads what is on screen
 * rather than the original plus a list of edits nothing downstream can apply.
 * `null` from `export()` means "unchanged" — an untouched picture is passed
 * through byte-for-byte instead of being re-encoded a generation worse.
 *
 * Zoom and pan are useZoomPan, the same maths the lightbox uses: the crop box
 * is fixed and the picture moves under it, which is the interaction people
 * already know from every avatar cropper.
 *
 * `file` may also be an address, so a link dropped on LpDropzone (its `link`
 * event) goes straight in. It is loaded with CORS, because a canvas holding a
 * picture from another origin without its permission cannot be read back, and
 * export is the whole point. A server that refuses CORS still gets its picture
 * shown and edited; export then reports `error` with cause "cors" rather than
 * throwing the browser's SecurityError at the caller.
 */
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import {
  coverScale,
  cropGeometry,
  exportType,
  type ImageEditorError,
  type ImageEditorErrorCause,
  imageTypeFromUrl,
  isSideways,
} from "./imageCrop"
import { useHotkeys } from "../composables/useHotkeys"
import { useReveal } from "../composables/useReveal"
import { useZoomPan } from "../composables/useZoomPan"
import LpButton from "./LpButton.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { keepRightPress, LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import LpIcon from "./LpIcon.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"

/** Wording of the image editor's controls and errors. */
export type ImageEditorLabels = {
  rotateLeft: string
  rotateRight: string
  zoomIn: string
  zoomOut: string
  reset: string
  canvas: string
  failed: string
  cors: string
}

const props = withDefaults(
  defineProps<{
    /** The picture to work on: a file, or an http(s)/data address. */
    file: File | Blob | string
    /**
     * Shape of the crop box.
     *
     * The named ones are shorthand for the common cases; a NUMBER is the real
     * interface — `:aspect="2.35"` for anamorphic, `:aspect="0.8"` for a
     * shelf label — so a consumer whose shape is not on the list is not stuck
     * choosing the nearest wrong one. "free" keeps the source's own
     * proportions and crops only what panning and zoom leave outside.
     */
    aspect?: "free" | "square" | "4:3" | "3:4" | "16:9" | number
    /** Longest edge of the exported image. Larger sources are scaled down. */
    maxEdge?: number
    /**
     * Encoding of the export; read the result's `blob.type` for the one used.
     *
     * JPEG, the default, is the smallest for photographs, the case this was
     * built for. It has no alpha channel, though: a transparent PNG comes back
     * with its background filled black, and a logo or an icon is ruined by the
     * crop. "source" keeps the picture's own format where a canvas can write it
     * (PNG, JPEG, WebP) and falls back to PNG for the ones it cannot (GIF, BMP,
     * SVG), so transparency survives either way. An animated GIF still comes
     * back as its first frame: a canvas holds one picture.
     */
    type?: "image/jpeg" | "image/png" | "image/webp" | "source"
    /** Quality of a lossy export (JPEG, WebP); PNG ignores it. */
    quality?: number
    /**
     * Labels for the toolbar. Defaulted in English rather than left blank: an
     * icon button with no accessible name is announced as "button", and the
     * kit cannot reach the consumer's translations. Apps with i18n pass their
     * own strings.
     */
    labels?: Partial<ImageEditorLabels>
    /** Fade the picture in when the editor first comes into view. */
    animate?: boolean
    /**
     * Class overrides per part: root, viewport (the crop frame), image, failure (the
     * can't-load notice), grid (the thirds while moving), cell (one of its nine),
     * toolbar, group (the rotate and the zoom button pairs), zoom (the zoom
     * reading), reset (the reset button).
     */
    ui?: UiOverrides<ImageEditorPart>
    /**
     * The right-click menu on the picture (also Shift+F10 / the menu key):
     * Rotate left, Rotate right, Zoom in, Zoom out, the crop's Aspect ratio,
     * Reset. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the editor's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { ui: undefined, aspect: "free", maxEdge: 2400, type: "image/jpeg", quality: 0.9, labels: () => ({}), animate: true, menu: true },
)

const emit = defineEmits<{
  /** The picture could not be opened, or (cause "cors") its crop cannot be exported. */
  (e: "error", error: ImageEditorError): void
  /** The menu changed the crop's shape: bind `v-model:aspect` to keep it. */
  (e: "update:aspect", aspect: ImageEditorAspect): void
}>()

type ImageEditorAspect = "free" | "square" | "4:3" | "3:4" | "16:9" | number
// The shape in force: the prop's, until the menu picks another (`update:aspect` says so).
const aspect = ref<ImageEditorAspect>(props.aspect)
watch(
  () => props.aspect,
  (value) => (aspect.value = value),
)

// Same rule as the rest of the kit: the entrance belongs to arrival, not to
// mount. An editor inside a dialog that opens a minute later still draws.
const { el: revealAnchor, revealed } = useReveal({ immediate: () => !props.animate })

const text = useLabels<ImageEditorLabels>(
  "imageEditor",
  {
    rotateLeft: "Rotate left",
    rotateRight: "Rotate right",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    reset: "Reset",
    canvas: "Crop area — arrows pan, +/− zoom, R rotates, Alt+wheel turns freely",
    failed: "This image couldn't be opened.",
    cors: "This image's server doesn't allow it to be edited here. Upload the file instead.",
  },
  () => props.labels,
)

const ASPECTS: Record<string, number | null> = {
  free: null,
  square: 1,
  "4:3": 4 / 3,
  "3:4": 3 / 4,
  "16:9": 16 / 9,
}

const source = shallowRef<ImageBitmap | HTMLImageElement | null>(null)
/** The address the preview shows: an object URL for a file, the address itself otherwise. */
const objectUrl = ref("")
/** The object URL this editor made and has to give back; never a caller's address. */
let ownedUrl = ""
/** The preview's `crossorigin`, matching how the picture was actually loaded. */
const previewCors = ref<"anonymous" | undefined>(undefined)
/** Loaded without CORS permission: shown, but the canvas cannot be exported. */
const tainted = ref(false)
const failed = ref(false)
const rotation = ref(0)
const viewport = ref<HTMLElement | null>(null)
const zoom = useZoomPan({ min: 1, max: 6 })

const frameSize = ref<{ width: number; height: number } | null>(null)

watch(viewport, (el) => zoom.setViewport(el))
// Fractional, not clientWidth: a rounded-down frame left a hairline of
// background showing along the edges of a turned picture. The first, rounded
// reading only holds the frame until the observer's first report.
useResizeObserver(
  viewport,
  (entry, el) => {
    frameSize.value = entry
      ? { width: entry.contentRect.width, height: entry.contentRect.height }
      : { width: el.clientWidth, height: el.clientHeight }
  },
  { immediate: true },
)

/** Which way up it ends, 0-270, whatever the accumulated angle. */
const upright = computed(() => ((rotation.value % 360) + 360) % 360)

/** Touched at all? An untouched picture is uploaded as it arrived — four turns
 *  back to where it started is not an edit, however far the dial travelled. */
const edited = computed(() => upright.value !== 0 || zoom.scale.value !== 1)

// Each file gets a generation: a slow decode of an earlier file must neither
// replace the current picture nor leak the bitmap it produced.
let generation = 0

watch(
  () => props.file,
  async (file) => {
    revoke()
    // Decoding needs the browser; on the server the editor renders empty.
    if (typeof document === "undefined") return
    rotation.value = 0
    zoom.reset()
    failed.value = false
    tainted.value = false
    const mine = ++generation
    let decoded: ImageBitmap | HTMLImageElement | null
    if (typeof file === "string") {
      // The preview waits for the load: shown before it, the <img> would make
      // its own request in a CORS mode that may not match the one that worked.
      const loaded = await loadAddress(file)
      decoded = loaded?.image ?? null
      if (mine === generation && loaded) {
        tainted.value = !loaded.cors
        previewCors.value = loaded.cors ? "anonymous" : undefined
        objectUrl.value = file
      }
    } else {
      previewCors.value = undefined
      ownedUrl = objectUrl.value = URL.createObjectURL(file)
      decoded = await decode(file, objectUrl.value)
    }
    if (mine !== generation) {
      if (decoded instanceof ImageBitmap) decoded.close()
      return
    }
    source.value = decoded
    if (!decoded) fail(typeof file === "string" ? "load" : "decode")
  },
  { immediate: true },
)

/*
 * A picture that does not open said nothing before: the decode resolved null,
 * the preview showed the browser's broken-image glyph, and export returned
 * null, which reads as "unchanged". Now the frame says so, the toolbar steps
 * back, and the caller hears about it.
 */
function fail(cause: ImageEditorErrorCause) {
  const url = typeof props.file === "string" ? props.file : undefined
  if (cause !== "cors") {
    failed.value = true
    objectUrl.value = ""
  }
  emit("error", { cause, message: cause === "cors" ? text.value.cors : text.value.failed, url })
}

function loadImage(url: string, cors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    if (cors) img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/*
 * An address is tried with CORS first, so the crop can be exported. A server
 * that does not send the header fails that request outright, which is not the
 * same as the picture missing: a second, plain request tells the two apart, and
 * a picture that opens only that way is still worth showing and lining up.
 */
async function loadAddress(url: string): Promise<{ image: HTMLImageElement; cors: boolean } | null> {
  const shared = await loadImage(url, true)
  if (shared) return { image: shared, cors: true }
  const plain = await loadImage(url, false)
  return plain ? { image: plain, cors: false } : null
}

/**
 * The picture, as something canvas can draw and measure.
 *
 * `createImageBitmap` first: it decodes off the main thread and hands back
 * real dimensions. It refuses SVG outright — "the source image could not be
 * decoded" — which is not a corner case here, since a screenshot tool or a
 * diagram export is exactly the sort of thing someone pastes in. So an <img>
 * is the fallback, and it decodes everything the browser can render.
 *
 * Without this the editor still SHOWED the picture — the <img> tag never
 * needed the bitmap — while silently measuring nothing: the frame fell back to
 * a square, and export returned null. A failure that looks like a layout
 * choice is the worst kind.
 */
async function decode(
  file: File | Blob,
  url: string,
): Promise<ImageBitmap | HTMLImageElement | null> {
  try {
    return await createImageBitmap(file)
  } catch {
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = url
    })
  }
}

/** Natural size, whichever kind of source came back. */
const sourceSize = computed(() => {
  const s = source.value
  if (!s) return null
  return "naturalWidth" in s
    ? { width: s.naturalWidth, height: s.naturalHeight }
    : { width: s.width, height: s.height }
})

function revoke() {
  if (ownedUrl) URL.revokeObjectURL(ownedUrl)
  ownedUrl = ""
  objectUrl.value = ""
  // By what it can do: the class is absent on the server and differs per window.
    if (source.value && "close" in source.value) source.value.close()
  source.value = null
}

onBeforeUnmount(() => {
  generation++
  revoke()
})

function rotate(by: number) {
  // Accumulated, never wrapped to 0-359. Normalising made the fourth quarter
  // turn read as 270 → 0, and CSS animates that as three quarters BACKWARD:
  // the picture unwound past every angle it had just come through instead of
  // completing the turn. Everything downstream takes a modulus of its own.
  rotation.value += by
  // The pan turns with the picture instead of being thrown away. Resetting was
  // the easy answer and the wrong one: someone zooms in on a rating plate,
  // turns the photograph upright, and has to find the plate again. A quarter
  // turn maps (x, y) to (-y, x) — the same rotation, applied to where they
  // were looking.
  const { x, y } = zoom.offset.value
  const quarters = ((by / 90) % 4 + 4) % 4
  let next = { x, y }
  for (let i = 0; i < quarters; i++) next = { x: -next.y, y: next.x }
  zoom.setView(next)
}

function reset() {
  rotation.value = 0
  zoom.reset()
}

/*
 * The frame is FIXED and the picture moves under it.
 *
 * The other model — a rectangle dragged around a still image by its handles —
 * was tried here first and it was the wrong one twice over. It gave two ways
 * to say the same thing (zoom the picture, or resize the frame), which is the
 * duplication this component is otherwise careful to avoid; and it put eight
 * bright handles permanently over the photograph being judged. This is the
 * model every avatar cropper and X itself settled on: aim the picture, and
 * what is inside the frame is what is kept.
 *
 * So there is no crop rectangle to store. What is kept is exactly what the
 * viewport shows, which the zoom and pan already describe.
 */
/** Shape of the frame, after the rotation has been applied. */
const boxRatio = computed(() => {
  if (typeof aspect.value === "number" && aspect.value > 0) return aspect.value
  const ratio = ASPECTS[aspect.value as string]
  if (ratio) return ratio
  const size = sourceSize.value
  if (!size) return 1
  // Snapped to the nearest quarter: a few degrees of levelling must not flip a
  // landscape frame to portrait.
  const turned = isSideways(rotation.value)
  const w = turned ? size.height : size.width
  const h = turned ? size.width : size.height
  return w / h
})

const frameStyle = computed(() => ({ aspectRatio: String(boxRatio.value) }))

/*
 * The picture is sized to cover the frame AFTER its turn, and centred. Filling
 * the frame with object-cover and then rotating the element left empty bands
 * on any non-square frame turned sideways, and at a free angle bare corners.
 */
const sized = computed(() => {
  const size = sourceSize.value
  const frame = frameSize.value
  if (!size || !frame || !frame.width || !frame.height) return null
  const cover = coverScale(size.width, size.height, frame.width, frame.height, rotation.value)
  const width = size.width * cover
  const height = size.height * cover
  return {
    width: `${width}px`,
    height: `${height}px`,
    left: "50%",
    top: "50%",
    marginLeft: `${-width / 2}px`,
    marginTop: `${-height / 2}px`,
    maxWidth: "none",
  }
})

const imageStyle = computed(() => ({
  ...sized.value,
  ...zoom.style.value,
  // Rotation sits innermost, after the composable's scale and translate, so a
  // drag still moves the picture the way the pointer went once it is turned.
  transform: `${zoom.style.value.transform} rotate(${rotation.value}deg)`,
  // A quarter turn travels. Snapping is how you lose track of which way the
  // picture went, and the rest of the kit moves — a control that jumps reads
  // as a different component. The composable suppresses its own transition
  // while a drag is in flight, and that wins here too.
  transition:
    zoom.style.value.transition ??
    `transform var(--duration-medium) var(--ease-emphasized)`,
}))

/*
 * What the frame holds, as a Blob. `null` when nothing was changed.
 *
 * Taken from the rendered viewport rather than recomputed: what the person
 * lined up on screen is what gets written, which is the one thing a cropper
 * has to be right about.
 */
async function exportImage(): Promise<Blob | null> {
  const picture = source.value
  const size = sourceSize.value
  const frame = viewport.value
  if (!picture || !size || !frame) return null
  if (!edited.value && aspect.value === "free") return null
  if (tainted.value) {
    fail("cors")
    return null
  }

  // The crop in upright space, from the same geometry the preview is drawn
  // with, then the whole source drawn through one transform: no per-quarter
  // special cases, and a free angle comes out as it looked on screen.
  const crop = cropGeometry({
    sourceWidth: size.width,
    sourceHeight: size.height,
    frameWidth: frameSize.value?.width ?? frame.clientWidth,
    frameHeight: frameSize.value?.height ?? frame.clientHeight,
    rotation: rotation.value,
    scale: zoom.scale.value,
    offset: zoom.offset.value,
  })

  const scale = Math.min(1, props.maxEdge / Math.max(crop.width, crop.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(crop.width * scale))
  canvas.height = Math.max(1, Math.round(crop.height * scale))
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(scale, scale)
  ctx.translate(-crop.centre.x, -crop.centre.y)
  ctx.rotate((rotation.value * Math.PI) / 180)
  ctx.drawImage(picture, -size.width / 2, -size.height / 2)

  // A picture that loaded with CORS can still taint the canvas (a redirect to
  // another origin); the browser says so by throwing here.
  try {
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputType.value, props.quality),
    )
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError") {
      tainted.value = true
      fail("cors")
      return null
    }
    throw error
  }
}

const outputType = computed(() =>
  exportType(props.type, typeof props.file === "string" ? imageTypeFromUrl(props.file) : props.file.type),
)

/*
 * The wheel.
 *
 * Bare, it zooms — that is what it already did and what the lightbox does with
 * it. Alt turns the picture instead, one degree a notch, fifteen with Shift.
 *
 * Alt and not Ctrl deliberately, even though Ctrl+wheel is the editor
 * convention: the browser has claimed Ctrl+wheel for page zoom, every other
 * application on the machine honours that, and a component in a web page that
 * takes it over is fighting a reflex rather than serving one. Figma can do it
 * because Figma is the whole page; a kit component is a guest on someone
 * else's.
 *
 * A degree at a time, because this is the same control as levelling a crooked
 * shot — the horizon adjustment and the free rotation are one gesture, not two
 * features that happen to both turn the picture.
 */
function onWheel(event: WheelEvent) {
  if (event.altKey) {
    event.preventDefault()
    const step = event.shiftKey ? 15 : 1
    rotation.value += Math.sign(event.deltaY) * step
    return
  }
  zoom.onWheel(event)
}

/*
 * Shortcuts, through the kit's registry rather than a switch of my own.
 *
 * useHotkeys answers three things a hand-rolled handler gets wrong, and one of
 * them bites here specifically: a Cyrillic layout changes the reported key,
 * so matching the letter alone would leave the shortcut dead for
 * the person most likely to be using this. Scoped to the viewport, so two
 * editors on a page do not both answer the same key.
 */
function pan(dx: number, dy: number, shift: boolean) {
  // Panning moves the picture under a fixed frame, so the arrow goes the way
  // the CONTENT should go — the opposite of scrolling a page.
  const step = shift ? 40 : 10
  const { x, y } = zoom.offset.value
  zoom.setView({ x: x + dx * step, y: y + dy * step })
}

useHotkeys(
  () => [
    { key: "arrowleft", handler: () => pan(1, 0, false) },
    { key: "arrowleft", shift: true, handler: () => pan(1, 0, true) },
    { key: "arrowright", handler: () => pan(-1, 0, false) },
    { key: "arrowright", shift: true, handler: () => pan(-1, 0, true) },
    { key: "arrowup", handler: () => pan(0, 1, false) },
    { key: "arrowup", shift: true, handler: () => pan(0, 1, true) },
    { key: "arrowdown", handler: () => pan(0, -1, false) },
    { key: "arrowdown", shift: true, handler: () => pan(0, -1, true) },
    { key: "+", handler: () => zoom.zoomBy(1.3) },
    { key: "=", handler: () => zoom.zoomBy(1.3) },
    { key: "-", handler: () => zoom.zoomBy(1 / 1.3) },
    { key: "r", code: "KeyR", handler: () => rotate(90) },
    // Shift reverses it, the way a modifier reverses a direction elsewhere.
    { key: "r", code: "KeyR", shift: true, handler: () => rotate(-90) },
    { key: "0", code: "Digit0", handler: reset },
  ],
  { scope: viewport },
)

/** What the editor answers to, for a consumer building a shortcuts dialog. */
const SHORTCUTS = [
  { keys: ["←", "→", "↑", "↓"], label: "Pan (Shift for a bigger step)" },
  { keys: ["+", "−"], label: "Zoom" },
  { keys: ["R"], label: "Rotate a quarter turn (Shift reverses)" },
  { keys: ["Alt", "wheel"], label: "Turn freely (Shift snaps to 15°)" },
  { keys: ["0"], label: "Reset" },
] as const

// The menu says what the toolbar says, in the editor's own words (scope "imageEditor").
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const named: Record<string, string> = { free: l.aspectFree, square: l.aspectSquare }
  const shapes: ImageEditorAspect[] = ["free", "square", "4:3", "3:4", "16:9"]
  if (typeof aspect.value === "number") shapes.push(aspect.value)
  const setAspect = (value: ImageEditorAspect) => {
    aspect.value = value
    emit("update:aspect", value)
  }
  return [
    { label: text.value.rotateLeft, icon: "lucide:rotate-ccw", onSelect: () => rotate(-90) },
    { label: text.value.rotateRight, icon: "lucide:rotate-cw", onSelect: () => rotate(90) },
    { label: text.value.zoomIn, icon: "lucide:zoom-in", separatorBefore: true, onSelect: () => zoom.zoomBy(1.2) },
    { label: text.value.zoomOut, icon: "lucide:zoom-out", disabled: zoom.scale.value <= 1, onSelect: () => zoom.zoomBy(1 / 1.2) },
    {
      label: l.aspect,
      icon: "lucide:crop",
      separatorBefore: true,
      children: m.choiceItems(
        shapes.map((value) => ({ value, label: typeof value === "number" ? value.toFixed(2) : (named[value] ?? value) })),
        (value) => value === aspect.value,
        setAspect,
      ),
    },
    m.resetItem(reset, !edited.value, text.value.reset),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !!source.value) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

defineExpose({ export: exportImage, reset, edited, shortcuts: SHORTCUTS })

// The editor lays out canvas and controls on a fixed gap, which a narrow panel has to tighten.
const ui = useUi<ImageEditorPart>(
  "imageEditor",
  () => ({
    root: "flex flex-col gap-3",
    viewport: "relative w-full touch-none overflow-hidden rounded-card border border-line bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    image: "lp-editor__image absolute select-none motion-reduce:transition-none",
    failure: "absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-muted",
    grid: "pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3",
    cell: "border-white/15",
    toolbar: "flex items-center gap-1.5 text-muted",
    group: "flex items-center rounded-control bg-surface-soft p-0.5",
    zoom: "min-w-10 text-center text-xs tabular-nums",
    reset: "ml-auto",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="revealAnchor"
    :class="rootClass"
    data-lp-image-editor
    data-part="root"
    v-bind="rest">
    <!-- The frame is the crop. The picture moves under it, which is the
         interaction every avatar cropper already taught people. -->
    <!-- Focusable, because everything here is otherwise a mouse gesture: a
         person on a keyboard could reach the toolbar buttons and nothing else,
         and panning a zoomed picture was unreachable entirely. -->
    <div
      ref="viewport"
      tabindex="0"
      role="application"
      :aria-label="text.canvas"
      :class="ui.viewport" data-part="viewport"
      :style="frameStyle"
      @wheel.prevent="onWheel"
      @pointerdown="zoom.onPointerDown"
      @pointermove="zoom.onPointerMove"
      @pointerup="zoom.onPointerUp"
      @pointercancel="zoom.onPointerUp"
      @pointerdown.capture="menu && keepRightPress($event)"
      @contextmenu="menuHost.onContextMenu"
    >
      <img
        v-if="objectUrl"
        :src="objectUrl"
        :crossorigin="previewCors"
        alt=""
        draggable="false"
        :class="[ui.image, [
          sized ? '' : 'inset-0 size-full object-cover',
          zoom.panning.value ? 'cursor-grabbing' : 'cursor-grab',
          animate && !revealed ? 'lp-editor__image--waiting' : '',
        ]]"
        data-part="image"
        :style="imageStyle"
      >

      <!-- The same failed state the lightbox and gallery draw, in place of the
           browser's broken-image glyph. -->
      <Transition
        enter-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
        leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
      >
        <div
          v-if="failed"
          role="alert"
          :class="ui.failure" data-part="failure"
        >
          <LpIcon name="lucide:image-off" :size="40" />
          <p class="text-sm">{{ text.failed }}</p>
        </div>
      </Transition>

      <!-- Thirds, only while the picture is being moved. A composition guide
           belongs to the moment of composing; left on, it is one more thing to
           look past for all the time you are not. -->
      <Transition
        enter-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
        leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
      >
        <div
          v-if="zoom.panning.value"
          :class="ui.grid" data-part="grid"
        >
          <div
            v-for="i in 9"
            :key="i"
            :class="[ui.cell, [i % 3 !== 0 ? 'border-r' : '', i < 7 ? 'border-b' : '']]"
            data-part="cell"
          />
        </div>
      </Transition>
    </div>

    <!-- Two operations, shown as two. Five loose icons in a row — with two of
         them opposite pairs — read as five unrelated things; grouped, each
         pair is one control with a direction, and the zoom reading sits
         between the buttons that move it. -->
    <div :class="ui.toolbar" data-part="toolbar">
      <div :class="ui.group" data-part="group">
        <LpButton
          size="sm"
          variant="ghost"
          :disabled="!source"
          :title="text.rotateLeft"
          :aria-label="text.rotateLeft"
          @click="rotate(-90)"
        >
          <LpIcon name="lucide:rotate-ccw" :size="16" />
        </LpButton>
        <LpButton
          size="sm"
          variant="ghost"
          :disabled="!source"
          :title="text.rotateRight"
          :aria-label="text.rotateRight"
          @click="rotate(90)"
        >
          <LpIcon name="lucide:rotate-cw" :size="16" />
        </LpButton>
      </div>

      <div :class="ui.group" data-part="group">
        <LpButton
          size="sm"
          variant="ghost"
          :disabled="!source || zoom.scale.value <= 1"
          :title="text.zoomOut"
          :aria-label="text.zoomOut"
          @click="zoom.zoomBy(1 / 1.2)"
        >
          <LpIcon name="lucide:minus" :size="16" />
        </LpButton>
        <!-- Tabular, so the digits do not shuffle their own width as it moves. -->
        <span :class="ui.zoom" data-part="zoom">
          {{ Math.round(zoom.scale.value * 100) }}%
        </span>
        <LpButton
          size="sm"
          variant="ghost"
          :disabled="!source"
          :title="text.zoomIn"
          :aria-label="text.zoomIn"
          @click="zoom.zoomBy(1.2)"
        >
          <LpIcon name="lucide:plus" :size="16" />
        </LpButton>
      </div>

      <!-- Only once there is something to undo: a permanently dimmed control
           is a question the eye answers on every pass. -->
      <LpButton v-if="edited" size="sm" variant="ghost" :class="ui.reset" data-part="reset" @click="reset">
        <LpIcon name="lucide:undo-2" :size="15" />
        {{ text.reset }}
      </LpButton>
    </div>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>

<style scoped>
/* The picture settles into the frame instead of appearing in it. Scale rather
   than a slide: the frame is the fixed thing here and the image lives inside
   it, so anything that moved would read as a crop that had shifted. */
.lp-editor__image {
  animation: lp-editor-in var(--duration-slow) var(--ease-settle) both;
}

.lp-editor__image--waiting {
  opacity: 0;
  animation: none;
}

@keyframes lp-editor-in {
  from {
    opacity: 0;
    scale: 1.04;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lp-editor__image,
  .lp-editor__image--waiting {
    opacity: 1;
    scale: 1;
    animation: none;
  }
}
</style>
