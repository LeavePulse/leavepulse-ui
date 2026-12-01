<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The image accordion's parts, for its `ui` prop, `lpConfig({ ui: { imageAccordion } })` and `[data-part]` CSS. */
export type ImageAccordionPart = "root" | "panel" | "image" | "caption"

/** One picture of an LpImageAccordion. */
/** Wording of LpImageAccordion's panel menu. */
export type ImageAccordionLabels = { openImage: string; copyAddress: string }

export interface ImageAccordionItem {
  src: string
  alt: string
  /** A line shown on the picture while it is open. */
  caption?: string
}
</script>

<script setup lang="ts">
/*
 * Pictures in a row of narrow panels; the one pointed at (or focused) opens
 * wide while its neighbours give way around it, the row keeping its width:
 * a portfolio, a set of maps, the worlds of a server.
 *
 *   <LpImageAccordion :items="worlds" v-model="picked" class="h-72" />
 *
 * - `open` (0..100) is how much room the one pointed at takes, `reach`
 *   (0..100) how far the swell carries into its neighbours, `bounce` (0..100)
 *   how much it rings as it settles; `gap` is the air between panels, and the
 *   corners follow it.
 * - Each panel's share moves on its own spring, so a quick sweep across the
 *   row reads as one wave.
 * - A group of buttons to the keyboard: Tab enters on the open one, ← → walk
 *   (and open) the panels, Enter or Space picks (`v-model`, `select`). With
 *   nothing pointed at, the picked one stays open.
 * - The open panel's caption fades in. A soft swell sound as one opens.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { springOf, stepSpring } from "../composables/useSpring"
import { useSound } from "../sound/useSound"
import { useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    items: ImageAccordionItem[]
    /** How much room the panel pointed at takes, 0..100. */
    open?: number
    /** How far the swell carries into its neighbours, 0..100. */
    reach?: number
    /** How much a panel rings as it settles, 0..100. */
    bounce?: number
    /** Px between panels. */
    gap?: number
    labels?: Partial<ImageAccordionLabels>
    /** Classes per part: root (the row), panel (each picture's button), image, caption (the line on an open one). */
    ui?: UiOverrides<ImageAccordionPart>
  }>(),
  { open: 50, reach: 35, bounce: 10, gap: 8 },
)
const picked = defineModel<number | null>({ default: null })
const emit = defineEmits<{ (e: "select", index: number, item: ImageAccordionItem): void }>()

const labels = useLabels<ImageAccordionLabels>("imageAccordion", { openImage: "Open image in a new tab", copyAddress: "Copy image address" }, () => props.labels)
const clipboard = useClipboard()
const menuOf = (item: ImageAccordionItem): ContextMenuItemDef[] => [
  { label: labels.value.openImage, icon: "lucide:external-link", onSelect: () => root.value && nodeWindow(root.value).open(item.src, "_blank", "noopener") },
  { label: labels.value.copyAddress, icon: "lucide:link", onSelect: () => void clipboard.copy(new URL(item.src, root.value?.ownerDocument.baseURI).href) },
]

const pointed = ref<number | null>(null)
const focused = ref<number | null>(null)
const active = computed(() => pointed.value ?? focused.value ?? picked.value)

/* The share each panel aims for: the open one grows by `open`, its nearest neighbours keep part of `reach`, the rest give way. */
function targetOf(i: number): number {
  const at = active.value
  if (at === null) return 1
  const d = Math.abs(i - at)
  if (d === 0) return 1 + 3.6 * (props.open / 100)
  if (d === 1) return 1 + 0.55 * (props.reach / 100)
  return 1
}

/* One spring per panel, stepped in one frame loop. */
const state = ref<{ x: number; v: number }[]>([])
watch(
  () => props.items.length,
  (n) => (state.value = Array.from({ length: n }, (_, i) => state.value[i] ?? { x: 1, v: 0 })),
  { immediate: true },
)
const root = ref<HTMLElement | null>(null)
let frame = 0
let last = 0
function tick(now: number) {
  const dt = Math.min(0.064, (now - last) / 1000)
  last = now
  const s = springOf(props.bounce)
  let moving = false
  state.value = state.value.map((st, i) => {
    const target = targetOf(i)
    let next = st
    const steps = Math.max(1, Math.ceil(dt / 0.004))
    for (let k = 0; k < steps; k++) next = stepSpring(next, target, dt / steps, s)
    if (Math.abs(next.x - target) > 0.0008 || Math.abs(next.v) > 0.02) moving = true
    else next = { x: target, v: 0 }
    return next
  })
  frame = moving ? nodeWindow(root.value!).requestAnimationFrame(tick) : 0
}
watch(active, (now, before) => {
  const el = root.value
  if (!el) return
  const win = nodeWindow(el)
  if (prefersReducedMotion(win)) {
    state.value = state.value.map((_, i) => ({ x: targetOf(i), v: 0 }))
    return
  }
  if (now !== null && now !== before) sound.play("swell")
  if (!frame) {
    last = win.performance.now()
    frame = win.requestAnimationFrame(tick)
  }
})
onBeforeUnmount(() => frame && root.value && nodeWindow(root.value).cancelAnimationFrame(frame))
const sound = useSound()

/* Keys: a roving group; focus opens, Enter or Space picks. */
const buttons = ref<HTMLElement[]>([])
const stop = computed(() => picked.value ?? focused.value ?? 0)
function onKeydown(event: KeyboardEvent, i: number) {
  const el = root.value
  const rtl = el ? nodeWindow(el).getComputedStyle(el).direction === "rtl" : false
  const step: Record<string, number> = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }
  let next: number | null = null
  if (event.key in step) next = (i + step[event.key]! + props.items.length) % props.items.length
  else if (event.key === "Home") next = 0
  else if (event.key === "End") next = props.items.length - 1
  if (next === null) return
  event.preventDefault()
  buttons.value[next]?.focus()
}
function pick(i: number) {
  picked.value = i
  emit("select", i, props.items[i]!)
}

const ui = useUi<ImageAccordionPart>(
  "imageAccordion",
  () => ({
    root: "flex h-72 w-full min-w-0",
    panel: "group/panel relative min-w-0 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    image: "pointer-events-none absolute inset-0 size-full select-none object-cover",
    caption:
      "pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-3 pb-2.5 pt-8 text-start text-sm font-medium text-white transition-[opacity,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    ref="root"
    v-bind="rest"
    :class="rootClass"
    :style="{ gap: `${gap}px` }"
    role="group"
    data-lp-image-accordion
    data-part="root"
    @pointerleave="pointed = null"
  >
    <LpContextMenu v-for="(item, i) in items" :key="i" :items="menuOf(item)" :title="item.alt">
    <button
      :ref="(el) => el && (buttons[i] = el as HTMLElement)"
      type="button"
      :tabindex="i === stop ? 0 : -1"
      :aria-label="item.alt"
      :aria-pressed="picked === i ? 'true' : 'false'"
      :class="ui.panel"
      :style="{ flex: `${state[i]?.x ?? 1} 1 0%`, borderRadius: `${Math.max(6, gap * 1.75)}px` }"
      data-part="panel"
      :data-open="active === i ? '' : undefined"
      @pointerenter="pointed = i"
      @focus="focused = i"
      @blur="focused = null"
      @click="pick(i)"
      @keydown="onKeydown($event, i)"
    >
      <img :src="item.src" alt="" draggable="false" :class="ui.image" data-part="image" />
      <span
        v-if="item.caption"
        :class="[ui.caption, active === i ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0']"
        aria-hidden="true"
        data-part="caption"
      >{{ item.caption }}</span>
    </button>
    </LpContextMenu>
  </div>
</template>
