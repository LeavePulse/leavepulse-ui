<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpSignaturePad. */
export type SignaturePadLabels = {
  /** Under the line while it is empty. */
  placeholder: string
  /** The drawing surface's name. */
  pad: string
  clear: string
  undo: string
  /** Switch to typing the name, and back. */
  type: string
  draw: string
  /** The typed name field. */
  typedName: string
  /** Announced when a signature is there. */
  signed: string
}

/** One stroke: points with their pressure, in CSS pixels of the pad. */
export type SignatureStroke = { x: number; y: number; p: number }[]

/** The signature pad's parts, for its `ui` prop, `lpConfig({ ui: { signaturePad } })` and `[data-part]` CSS. */
export type SignaturePadPart = "root" | "pad" | "canvas" | "line" | "placeholder" | "input" | "toolbar" | "button"
</script>

<script setup lang="ts">
/*
 * A signature, drawn with a finger, a pen or a mouse: a delivery accepted, a
 * contract agreed, a change approved.
 *
 *   <LpSignaturePad v-model="signature" />          v-model: a PNG data URL, "" when empty
 *
 * - The line is drawn as curves through the points, thinner where the hand
 *   moved fast and, with a pen, heavier where it pressed. It is kept as
 *   points, so it is redrawn sharp on a high-density screen, after a resize
 *   and in the theme's ink when the theme changes.
 * - Undo (the button or Ctrl/⌘+Z on the pad) takes back the last stroke,
 *   Clear takes all of it. `v-model:strokes` holds the raw strokes for an app
 *   that wants to store or replay them; `toSVG()` gives a vector copy.
 * - A pad cannot be drawn on from a keyboard, so "Type instead" offers a
 *   field: the typed name is set in a handwriting face and becomes the
 *   signature the same way. The pad itself is a focusable image named by
 *   whether it is signed.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { matchesCombo } from "../composables/useHotkeys"
import { useResizeObserver } from "../composables/useResizeObserver"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useTextHistory } from "../composables/useTextHistory"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/useView"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    /** Height of the pad in px; it fills its width. */
    height?: number
    /** Line width at rest, px. */
    width?: number
    disabled?: boolean
    /** Offer typing the name instead of drawing it. */
    typeable?: boolean
    /**
     * The ink of the exported picture (the v-model). The pad draws in the
     * theme's text colour, which is light in a dark theme: exported as such,
     * the signature vanished on a white page. The picture is always this ink
     * on a transparent ground, whatever theme it was signed in.
     */
    exportInk?: string
    labels?: Partial<SignaturePadLabels>
    /**
     * Class overrides per part: root, pad (the drawing box), canvas, line (the dashed
     * line to sign on), placeholder (the hint under it), input (the typed name),
     * toolbar (the button row), button (each of its buttons).
     */
    ui?: UiOverrides<SignaturePadPart>
  }>(),
  { ui: undefined, height: 180, width: 2.6, typeable: true, exportInk: "#111111" },
)

const model = defineModel<string>({ default: "" })
const strokes = defineModel<SignatureStroke[]>("strokes", { default: () => [] })
const emit = defineEmits<{ (e: "end"): void }>()

const labels = useLabels<SignaturePadLabels>(
  "signaturePad",
  {
    placeholder: "Sign here",
    pad: "Signature pad",
    clear: "Clear",
    undo: "Undo",
    type: "Type instead",
    draw: "Draw instead",
    typedName: "Your name",
    signed: "Signed",
  },
  () => props.labels,
)

const canvas = ref<HTMLCanvasElement | null>(null)
const box = ref<HTMLElement | null>(null)
const typing = ref(false)
const typed = ref("")
const empty = computed(() => (typing.value ? !typed.value.trim() : strokes.value.length === 0))

let ctx: CanvasRenderingContext2D | null = null
let cssWidth = 0
function ink(): string {
  const el = box.value
  return el ? nodeWindow(el).getComputedStyle(el).color : "#000"
}

/* Size the bitmap to the box at the screen's density. */
function fit() {
  const c = canvas.value
  const el = box.value
  if (!c || !el) return
  const dpr = nodeWindow(el).devicePixelRatio || 1
  cssWidth = el.clientWidth
  c.width = Math.round(cssWidth * dpr)
  c.height = Math.round(props.height * dpr)
  ctx = c.getContext("2d")
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  redraw()
}

/* Width at a point: thinner when fast, heavier with a pen's pressure. */
function widthAt(speed: number, pressure: number) {
  const fast = Math.min(1, speed / 2.2)
  const press = pressure > 0 && pressure !== 0.5 ? 0.55 + pressure * 0.9 : 1
  return props.width * (1.25 - 0.6 * fast) * press
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: SignatureStroke, color: string) {
  if (!stroke.length) return
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineCap = ctx.lineJoin = "round"
  if (stroke.length === 1) {
    const { x, y, p } = stroke[0]!
    ctx.beginPath()
    ctx.arc(x, y, widthAt(0, p) / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  // Quadratic curves between midpoints: smooth through every point, no corners.
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1]!
    const b = stroke[i]!
    const before = stroke[i - 2] ?? a
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / 4
    ctx.lineWidth = widthAt(speed, b.p)
    ctx.beginPath()
    ctx.moveTo((before.x + a.x) / 2, (before.y + a.y) / 2)
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
    ctx.stroke()
  }
}

/* Everything on one canvas in one colour: the screen's in the theme's ink, the export's in `exportInk`. */
function paint(ctx: CanvasRenderingContext2D, width: number, height: number, color: string) {
  ctx.clearRect(0, 0, width, height)
  if (typing.value) {
    if (typed.value.trim()) {
      ctx.fillStyle = color
      ctx.textBaseline = "alphabetic"
      ctx.font = `${Math.round(props.height * 0.32)}px "Segoe Script", "Bradley Hand", "Brush Script MT", "Apple Chancery", cursive`
      ctx.fillText(typed.value.trim(), 24, props.height * 0.66, cssWidth - 48)
    }
    return
  }
  for (const stroke of strokes.value) drawStroke(ctx, stroke, color)
}

function redraw() {
  const c = canvas.value
  if (ctx && c) paint(ctx, c.width, c.height, ink())
}

function publish() {
  const c = canvas.value
  if (empty.value || !c) {
    model.value = ""
    return
  }
  const out = c.ownerDocument.createElement("canvas")
  out.width = c.width
  out.height = c.height
  const octx = out.getContext("2d")
  if (!octx) return
  const dpr = c.width / Math.max(1, cssWidth)
  octx.setTransform(dpr, 0, 0, dpr, 0, 0)
  paint(octx, out.width, out.height, props.exportInk)
  model.value = out.toDataURL("image/png")
}

/* Drawing. */
let current: SignatureStroke | null = null
function point(event: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return { x: event.clientX - r.left, y: event.clientY - r.top, p: event.pointerType === "pen" ? event.pressure : 0.5 }
}
function onDown(event: PointerEvent) {
  if (props.disabled || typing.value || event.button !== 0) return
  event.preventDefault()
  canvas.value!.setPointerCapture(event.pointerId)
  current = [point(event)]
  strokes.value = [...strokes.value, current]
  redraw()
}
function onMove(event: PointerEvent) {
  if (!current) return
  // Coalesced events: every point the hand made, not only one per frame.
  const events = event.getCoalescedEvents?.() ?? [event]
  for (const e of events.length ? events : [event]) current.push(point(e))
  const last = strokes.value.length - 1
  strokes.value = [...strokes.value.slice(0, last), current]
  redraw()
}
function onUp() {
  if (!current) return
  current = null
  publish()
  emit("end")
}

const menu = computed<ContextMenuItemDef[]>(() =>
  props.disabled
    ? []
    : [
        { label: labels.value.undo, icon: "lucide:undo-2", disabled: typing.value || !strokes.value.length, onSelect: undo },
        { label: labels.value.clear, icon: "lucide:eraser", disabled: empty.value, onSelect: clear },
        ...(props.typeable
          ? [{ label: typing.value ? labels.value.draw : labels.value.type, icon: typing.value ? "lucide:pen-line" : "lucide:keyboard", separatorBefore: true, onSelect: () => (typing.value = !typing.value) }]
          : []),
      ],
)

function undo() {
  if (typing.value || !strokes.value.length) return
  strokes.value = strokes.value.slice(0, -1)
  redraw()
  publish()
}
function clear() {
  if (typing.value) typed.value = ""
  else strokes.value = []
  redraw()
  publish()
}
/* Clear disables itself once there is nothing to clear: focus goes to where signing starts again, not to <body>. */
const nameInput = ref<HTMLInputElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
useTextHistory(nameInput, { value: () => typed.value, enabled: () => !props.disabled })
function clearFromButton(event: MouseEvent) {
  const button = event.currentTarget as HTMLElement
  const had = button.ownerDocument.activeElement === button
  clear()
  if (had) void nextTick(() => (typing.value ? nameInput.value : canvas.value)?.focus())
}
function onKeydown(event: KeyboardEvent) {
  if (matchesCombo(event, "Ctrl+Z")) {
    event.preventDefault()
    undo()
  }
}

watch(typed, () => {
  redraw()
  publish()
})
watch(typing, async () => {
  await nextTick()
  redraw()
  publish()
})
watch(strokes, (now, before) => {
  // The app replaced them (a stored signature): draw what it gave.
  if (now !== before && !current) {
    redraw()
    publish()
  }
})

/* Redraw on resize and when the theme changes the ink; refit when the height changes. */
watch(() => props.height, () => nextTick(fit))
let themeWatch: MutationObserver | null = null
useResizeObserver(box, () => {
  if (box.value && Math.abs(box.value.clientWidth - cssWidth) > 0.5) fit()
})
onMounted(() => {
  fit()
  const view = box.value ? nodeWindow(box.value) : null
  const doc = box.value?.ownerDocument
  if (doc && view?.MutationObserver) {
    // The screen follows the theme; the exported picture keeps its own ink, so it is not re-published.
    themeWatch = new view.MutationObserver(() => redraw())
    themeWatch.observe(doc.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] })
  }
})
onBeforeUnmount(() => {
  themeWatch?.disconnect()
})

/** The signature as SVG: one path per stroke, at the pad's size. */
function toSVG(): string {
  const paths = strokes.value
    .map((s) => {
      if (s.length === 1) return `<circle cx="${s[0]!.x.toFixed(1)}" cy="${s[0]!.y.toFixed(1)}" r="${(props.width / 2).toFixed(1)}" fill="currentColor"/>`
      let d = `M${s[0]!.x.toFixed(1)} ${s[0]!.y.toFixed(1)}`
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1]!
        const b = s[i]!
        d += ` Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)}`
      }
      return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${props.width}" stroke-linecap="round" stroke-linejoin="round"/>`
    })
    .join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(cssWidth)} ${props.height}" width="${Math.round(cssWidth)}" height="${props.height}">${paths}</svg>`
}
defineExpose({ clear, undo, toSVG })

const ui = useUi<SignaturePadPart>(
  "signaturePad",
  () => ({
    root: "flex w-full flex-col gap-2",
    pad: "relative overflow-hidden rounded-card border border-line bg-surface-soft text-ink transition-colors duration-[var(--duration-fast)]",
    canvas: "absolute inset-0 size-full touch-none rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    line: "pointer-events-none absolute inset-x-6 border-b border-dashed border-line-strong",
    placeholder: "pointer-events-none absolute start-6 flex items-center gap-1.5 text-sm text-muted",
    input: "absolute inset-x-4 top-3 rounded-control border border-line bg-surface-raised px-3 py-1.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-ring",
    toolbar: "flex items-center gap-1",
    button: "inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-xs text-muted outline-none transition-colors hover:bg-ink/[0.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-signature-pad data-part="root" :data-empty="empty ? '' : undefined" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div
      ref="box"
      data-part="pad"
      :class="[ui.pad, disabled ? 'opacity-55' : '', typing ? '' : 'cursor-crosshair', 'focus-within:border-brand']"
      :style="{ height: `${height}px` }"
    >
      <canvas
        ref="canvas"
        :class="ui.canvas"
        data-part="canvas"
        role="img"
        :tabindex="typing || disabled ? -1 : 0"
        :aria-label="`${labels.pad}: ${empty ? labels.placeholder : labels.signed}`"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @keydown="onKeydown"
      />
      <!-- The line to sign on, and what to do while it is empty. -->
      <div :class="ui.line" data-part="line" :style="{ top: `${height * 0.7}px` }" aria-hidden="true" />
      <Transition
        enter-active-class="transition-opacity duration-[var(--duration-fast)]"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-[var(--duration-fast)]"
        leave-to-class="opacity-0"
      >
        <span
          v-if="empty && !typing"
          :class="ui.placeholder"
          data-part="placeholder"
          :style="{ top: `${height * 0.7 + 6}px` }"
          aria-hidden="true"
        >
          <LpIcon name="lucide:pen-line" :size="13" /> {{ labels.placeholder }}
        </span>
      </Transition>
      <input
        v-if="typing"
        ref="nameInput"
        v-model="typed"
        type="text"
        autocomplete="name"
        :aria-label="labels.typedName"
        :placeholder="labels.typedName"
        :disabled="disabled"
        :class="ui.input"
        data-part="input"
      />
    </div>
    <div :class="ui.toolbar" data-part="toolbar">
      <button
        v-if="typeable"
        type="button"
        :class="ui.button"
        data-part="button"
        :disabled="disabled"
        @click="typing = !typing"
      >
        <LpIcon :name="typing ? 'lucide:pen-line' : 'lucide:keyboard'" :size="13" />
        {{ typing ? labels.draw : labels.type }}
      </button>
      <button
        v-if="!typing"
        type="button"
        :class="['ms-auto', ui.button, 'disabled:opacity-40']"
        data-part="button"
        :disabled="disabled || !strokes.length"
        @click="undo"
      >
        <LpIcon name="lucide:undo-2" :size="13" /> {{ labels.undo }}
      </button>
      <button
        type="button"
        :class="[ui.button, 'disabled:opacity-40', typing ? 'ms-auto' : '']"
        data-part="button"
        :disabled="disabled || empty"
        @click="clearFromButton"
      >
        <LpIcon name="lucide:eraser" :size="13" /> {{ labels.clear }}
      </button>
    </div>
    <LpLiveRegion :text="empty ? '' : labels.signed" />
      </div>
    </LpContextMenu>
  </div>
</template>
