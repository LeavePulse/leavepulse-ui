<script lang="ts">
export default { inheritAttrs: false }

/** How the player opens: the spring's feel, or false for no motion at all. */
export type PlayerMotion = SpringFeel | boolean
</script>

<script setup lang="ts">
/*
 * The player's full view growing out of its bar. One number, 0 (the bar) to 1
 * (the whole window), places everything: the sheet's top edge and sides, the
 * cover on its way from the small square to the large one, what fades out and
 * what fades in. A press sends the number on a spring; a finger holds it
 * directly; and since both write the same number, a motion can be caught,
 * turned round or let go at any point with nothing to jump.
 *
 * While it moves, the bar and the cover are copies in the sheet's own layer:
 * only transforms and opacities change, never the layout under them.
 *
 * Under reduced motion it fades; a finger still moves it, since that is the
 * person's own movement.
 */
import { DialogContent, DialogDescription, DialogPortal, DialogRoot, DialogTitle } from "reka-ui"
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { clamp } from "../composables/clamp"
import { useDialogFocus } from "../composables/dialogFocus"
import { prefersReducedMotion } from "../composables/easing"
import { DISMISS_RATIO, shouldDismiss } from "../composables/gesture"
import { paced } from "../composables/motionLevel"
import { createGesture, type GestureEnd, type GestureState } from "../composables/useGesture"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useModelOverlayHistory, type OverlayHistoryMode } from "../composables/useOverlayHistory"
import { useSpring, type SpringFeel } from "../composables/useSpring"
import { nodeWindow, usePortalTarget } from "../composables/useView"
import { useSound } from "../sound/useSound"
import { useModalLayer } from "./modalDepth"

const props = defineProps<{
  title: string
  /** What it grows out of. */
  origin: () => HTMLElement | null
  motion: PlayerMotion
  history?: OverlayHistoryMode
  scrimClass?: string
}>()
const open = defineModel<boolean>("open", { required: true })
const { class: rootClass, attrs: passed } = useMergedAttrs("fixed inset-x-0 top-(--lp-window-top) bottom-0 overflow-hidden bg-surface-raised text-ink outline-none")

/** The part of the bar and of the view that hold the cover. */
const COVER = "[data-player-cover] > *"

const alive = ref(false)
const content = ref<{ $el: HTMLElement } | null>(null)
const inner = ref<HTMLElement | null>(null)
const copies = ref<HTMLElement | null>(null)
const scrim = ref<HTMLElement | null>(null)
const spring = useSpring(0, () => (typeof props.motion === "object" ? props.motion : { bounce: 0 }))
const still = () => props.motion === false || prefersReducedMotion()

const { claim, release, layer } = useModalLayer({ element: () => content.value?.$el })
watch(alive, (now) => (now ? claim() : release()))
onBeforeUnmount(release)
const focus = useDialogFocus({ panel: () => content.value?.$el, open: () => alive.value, initialFocus: () => undefined })
useModelOverlayHistory({ mode: () => props.history, open: () => open.value, setOpen: (now) => (open.value = now), allowClose: async () => true })
const sound = useSound()

interface Box {
  x: number
  y: number
  width: number
  height: number
}
interface Flight {
  /** The bar in the window. */
  from: Box
  width: number
  height: number
  radius: number
  bar: HTMLElement | null
  cover: { el: HTMLElement; from: Box; to: Box; radius: [number, number]; hidden: HTMLElement } | null
}
let flight: Flight | null = null
const boxOf = (el: Element, base?: DOMRect): Box => {
  const box = el.getBoundingClientRect()
  return { x: box.left - (base?.left ?? 0), y: box.top - (base?.top ?? 0), width: box.width, height: box.height }
}
const shown = (el: HTMLElement | null | undefined): el is HTMLElement => !!el && el.getBoundingClientRect().width > 0

/* Measures both ends and puts the copies in place. Reads first, writes after: one layout. */
function lift() {
  const sheet = content.value?.$el
  if (!sheet || !copies.value) return
  land()
  const win = nodeWindow(sheet)
  const base = sheet.getBoundingClientRect()
  const origin = props.origin()
  const bar = shown(origin) ? origin : null
  const small = bar && [...bar.querySelectorAll<HTMLElement>(COVER)].find(shown)
  const large = sheet.querySelector<HTMLElement>(COVER)
  const from = bar ? boxOf(bar) : { x: 0, y: base.height, width: base.width, height: 0 }
  const radiusOf = (el: Element, box: Box) => Math.min(Number.parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0, box.height / 2)
  const next: Flight = { from, width: base.width, height: base.height, radius: bar ? radiusOf(bar, from) : 0, bar: null, cover: null }
  if (small && shown(large)) {
    const a = boxOf(small)
    const b = boxOf(large, base)
    next.cover = { el: large.cloneNode(true) as HTMLElement, from: { ...a, y: a.y - from.y }, to: b, radius: [radiusOf(small, a), radiusOf(large, b)], hidden: large }
  }
  if (bar) {
    next.bar = bar.cloneNode(true) as HTMLElement
    for (const el of next.bar.querySelectorAll<HTMLElement>(COVER)) el.style.visibility = "hidden"
    next.bar.style.cssText += `;position:absolute;inset:0 auto auto ${from.x}px;width:${from.width}px;height:${from.height}px;margin:0;will-change:opacity`
    copies.value.append(next.bar)
  }
  if (next.cover) {
    const { el, to, hidden } = next.cover
    el.style.cssText += `;position:absolute;inset:0 auto auto 0;margin:0;width:${to.width}px;height:${to.height}px;transform-origin:0 0;will-change:transform`
    copies.value.append(el)
    hidden.style.visibility = "hidden"
  }
  flight = next
}
/** Takes the copies away: the real bar or the real cover stand exactly where they are. */
function land() {
  if (flight?.cover) flight.cover.hidden.style.visibility = ""
  copies.value?.replaceChildren()
  flight = null
}

const mix = (a: number, b: number, p: number) => a + (b - a) * p
function draw() {
  const sheet = content.value?.$el
  if (!sheet || !flight || !inner.value) return
  const p = clamp(spring.value.value, 0, 1)
  const { from, cover, bar } = flight
  const rest = 1 - p
  sheet.style.transform = `translate3d(0,${from.y * rest}px,0)`
  const right = flight.width - from.x - from.width
  // The parts of the window the bar does not cover: a side bar beside it, a navigation under it.
  const under = flight.height - from.y - from.height
  sheet.style.clipPath =
    p < 1 && (from.x > 1 || right > 1 || under > 1 || flight.radius)
      ? `inset(0 ${Math.max(0, right * rest)}px ${under > 1 ? (flight.height - from.height) * rest : 0}px ${from.x * rest}px round ${flight.radius * rest}px)`
      : ""
  inner.value.style.opacity = String(clamp((p - 0.12) / 0.5, 0, 1))
  if (scrim.value) scrim.value.style.opacity = String(p)
  if (bar) bar.style.opacity = String(clamp(1 - p / 0.25, 0, 1))
  if (cover) {
    const { el, from: a, to: b, radius } = cover
    const sx = mix(a.width, b.width, p) / b.width
    const sy = mix(a.height, b.height, p) / b.height
    el.style.transform = `translate3d(${mix(a.x, b.x, p)}px,${mix(a.y, b.y, p)}px,0) scale(${sx},${sy})`
    el.style.borderRadius = `${mix(radius[0], radius[1], p) / Math.min(sx, sy)}px`
  }
}
watch(spring.value, draw, { flush: "sync" })

/** At an end: the whole window, or nothing at all. */
function rest() {
  const sheet = content.value?.$el
  if (spring.value.value >= 1) {
    land()
    if (sheet) sheet.style.transform = sheet.style.clipPath = ""
    if (inner.value) inner.value.style.opacity = ""
  } else if (spring.value.value <= 0) {
    land()
    alive.value = false
  }
}

let turn = 0
async function mount() {
  if (alive.value) return
  spring.set(0)
  alive.value = true
  await nextTick()
  await nextTick()
  if (still() && !gestureOn) return
  lift()
  draw()
}
async function go(to: 0 | 1, velocity?: number) {
  const mine = ++turn
  if (to) await mount()
  if (mine !== turn || !alive.value) return
  const sheet = content.value?.$el
  if (still()) {
    // A held sheet was let go under reduced motion: it is simply there, or gone.
    const seen = spring.value.value
    if (to) {
      spring.set(1)
      rest()
      if (props.motion !== false && seen < 0.5) sheet?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: paced(160) })
      return
    }
    if (props.motion !== false) await sheet?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: paced(120), fill: "forwards" }).finished.catch(() => {})
    if (mine !== turn) return void sheet?.getAnimations().forEach((one) => one.cancel())
    spring.set(0)
    return rest()
  }
  if (!flight) {
    lift()
    draw()
  }
  // The frame that built the view is long; the motion starts on the next one.
  if (to && spring.value.value === 0) await new Promise((done) => nodeWindow(sheet ?? document).requestAnimationFrame(done))
  if (mine !== turn) return
  await spring.to(to, { velocity })
  if (mine === turn) rest()
}
watch(open, (now) => {
  sound.play(now ? "open" : "close")
  if (!gestureOn) void go(now ? 1 : 0)
})

/* The finger: up on the bar, down on the view. */
let gestureOn = false
let base = 0
/** Where the finger is, and where it was when the view was ready to follow it. */
let finger = 0
let from = 0
function hold(state: GestureState) {
  finger = state.movement.y
  if (!flight) return
  spring.set(clamp(base - (finger - from) / Math.max(120, flight.from.y), 0, 1))
}
async function start(state: GestureState) {
  gestureOn = true
  turn++
  base = alive.value ? spring.value.value : 0
  finger = state.movement.y
  await mount()
  if (!gestureOn) return
  if (!flight) lift()
  // It went on while the view was being built: the view starts from here, without a jump.
  from = finger
  draw()
}
function finish(end: GestureEnd) {
  gestureOn = false
  const room = Math.max(120, flight?.from.y ?? 0)
  const travelled = open.value ? 1 - spring.value.value : spring.value.value
  // The same release as a bottom sheet's, to the other end from whichever it began at.
  const turns = !end.cancelled && !!flight && shouldDismiss({ offset: travelled * room, velocity: end.velocity.y * (open.value ? 1 : -1), size: room, ratio: DISMISS_RATIO })
  const to = turns ? !open.value : open.value
  if (to !== open.value) open.value = to
  void go(to ? 1 : 0, (-end.velocity.y * 1000) / room)
}
/** For a press on the bar; the bar binds these. */
const pull = createGesture({ axis: "y", pointerTypes: ["touch", "pen"], followWindow: true, onDragStart: start, onDrag: hold, onDragEnd: finish })
const push = createGesture({
  axis: "y",
  pointerTypes: ["touch", "pen"],
  // Whatever scrolls or slides under the finger keeps it.
  ignore: "[role=slider], [data-lp-scroll-area], input, textarea",
  onDragStart: start,
  onDrag: hold,
  onDragEnd: finish,
})
onBeforeUnmount(() => {
  pull.dispose()
  push.dispose()
})

/* Turned or resized on the way: both ends are measured again and it goes on from the same place. */
function onResize() {
  if (!flight) return
  lift()
  draw()
}
watch(alive, (now, _, clean) => {
  if (!now) return
  window.addEventListener("resize", onResize)
  clean(() => window.removeEventListener("resize", onResize))
})
onBeforeUnmount(() => typeof window !== "undefined" && window.removeEventListener("resize", onResize))

const portalTo = usePortalTarget()
const style = computed(() => ({ zIndex: layer.value.panel }))
defineExpose({ pull: pull.handlers })
</script>

<template>
  <DialogRoot :open="alive" @update:open="(now) => now || (open = false)">
    <DialogPortal :to="portalTo">
      <div v-if="alive" ref="scrim" :class="[mergeClass('lp-scrim fixed inset-0 opacity-0', scrimClass), { 'lp-scrim--nested': layer.nested, 'lp-scrim--covered': layer.covered }]" data-part="scrim" :style="{ zIndex: layer.scrim }" aria-hidden="true" />
      <DialogContent
        ref="content"
        :class="rootClass"
        :style="style"
        data-lp-player-sheet
        data-part="sheet"
        v-bind="passed"
        @open-auto-focus="focus.onOpenAutoFocus"
        @close-auto-focus="focus.onCloseAutoFocus"
        @interact-outside.prevent
      >
        <DialogTitle class="sr-only">{{ title }}</DialogTitle>
        <DialogDescription class="sr-only" />
        <div
          ref="inner"
          class="h-full touch-none [--lp-now-safe-top:var(--lp-overlay-safe-top)] [--lp-now-safe-right:var(--lp-safe-right)] [--lp-now-safe-bottom:var(--lp-safe-bottom)] [--lp-now-safe-left:var(--lp-safe-left)]"
          @pointerdown="push.handlers.onPointerdown"
          @pointermove="push.handlers.onPointermove"
          @pointerup="push.handlers.onPointerup"
          @pointercancel="push.handlers.onPointercancel"
          @lostpointercapture="push.handlers.onLostpointercapture"
          @click.capture="push.handlers.onClickCapture"
        >
          <slot />
        </div>
        <div ref="copies" class="pointer-events-none absolute inset-0" aria-hidden="true" inert />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
