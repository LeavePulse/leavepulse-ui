<script lang="ts">
/** The image trail's parts, for its `ui` prop, `lpConfig({ ui: { imageTrail } })` and `[data-part]` CSS. */
export type ImageTrailPart = "root" | "layer" | "image" | "content"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * Images left behind the pointer as it crosses an area: a landing page's
 * hero, a gallery's cover, a "made with" wall. Each one pops up where the
 * pointer is, then shrinks and fades away.
 *
 *   <LpImageTrail :images="shots" class="h-80">…the hero's own content…</LpImageTrail>
 *
 * - A new image every `spacing` px of travel, taken from `images` in turn;
 *   each lives `lifetime` ms. At most `max` are out at once.
 * - Decoration only: the images take no pointer events and are hidden from
 *   screen readers. Content in the slot sits above them.
 * - A mouse or a pen leaves the trail; a finger scrolling does not. Under
 *   reduced motion there is no trail.
 */
import { onBeforeUnmount, ref } from "vue"
import { easingToken, prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    images: string[]
    /** Travel, px, between two images. */
    spacing?: number
    /** How long one image stays, ms. */
    lifetime?: number
    /** Width of an image, any CSS length. */
    size?: string
    /** Most images out at once. */
    max?: number
    disabled?: boolean
    /** Class overrides per part: root, layer (where the images land), image (one trail image), content (the slot above them). */
    ui?: UiOverrides<ImageTrailPart>
  }>(),
  { spacing: 90, lifetime: 900, size: "8rem", max: 12, disabled: false },
)

const layer = ref<HTMLElement | null>(null)
let lastX: number | null = null
let lastY = 0
let next = 0
const live = new Set<Animation>()

function onPointermove(event: PointerEvent) {
  if (props.disabled || event.pointerType === "touch" || !props.images.length || !layer.value) return
  const win = layer.value.ownerDocument.defaultView ?? undefined
  if (prefersReducedMotion(win)) return
  const box = layer.value.getBoundingClientRect()
  const x = event.clientX - box.left
  const y = event.clientY - box.top
  if (lastX !== null && Math.hypot(x - lastX, y - lastY) < props.spacing) return
  lastX = x
  lastY = y
  spawn(x, y)
}

function spawn(x: number, y: number) {
  const host = layer.value!
  if (live.size >= props.max) [...live][0]?.finish()
  const img = host.ownerDocument.createElement("img")
  img.src = props.images[next++ % props.images.length]!
  img.alt = ""
  img.draggable = false
  img.dataset.lpTrailImage = ""
  img.className = ui.value.image
  img.dataset.part = "image"
  Object.assign(img.style, { left: `${x}px`, top: `${y}px`, width: props.size, translate: "-50% -50%" })
  host.append(img)
  const tilt = (Math.random() - 0.5) * 14
  const anim = img.animate(
    [
      { transform: `scale(0.6) rotate(${tilt}deg)`, opacity: 0, offset: 0 },
      { transform: `scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.18 },
      { transform: `scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.55 },
      { transform: `scale(0.85) rotate(${tilt / 2}deg) translateY(12px)`, opacity: 0, offset: 1 },
    ],
    { duration: props.lifetime, easing: easingToken("ease-emphasized", undefined, host), fill: "forwards" },
  )
  live.add(anim)
  const done = () => {
    live.delete(anim)
    img.remove()
  }
  anim.finished.then(done, done)
}

function onPointerleave() {
  lastX = null
}

onBeforeUnmount(() => live.forEach((a) => a.cancel()))

const ui = useUi<ImageTrailPart>(
  "imageTrail",
  () => ({
    root: "relative isolate overflow-hidden",
    layer: "pointer-events-none absolute inset-0 z-0",
    image: "pointer-events-none absolute rounded-card object-cover shadow-panel",
    content: "relative z-[1] h-full",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-image-trail data-part="root" @pointermove="onPointermove" @pointerleave="onPointerleave">
    <div ref="layer" :class="ui.layer" data-part="layer" aria-hidden="true" />
    <div :class="ui.content" data-part="content">
      <slot />
    </div>
  </div>
</template>
