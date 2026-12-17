<script lang="ts">
/** The hint layer's parts, for its `ui` prop, `lpConfig({ ui: { hintLayer } })` and `[data-part]` CSS. */
export type HintLayerPart = "marker" | "pulse" | "dot" | "panel" | "title" | "text" | "actions"

export interface HintNote {
  title: string
  text?: string
}
</script>

<script setup lang="ts">
/*
 * Quiet "new" markers over `v-hint` elements, with a short note when the user
 * reaches for one. Nothing pops up by itself: a dot sits on the control, and
 * the note opens only when the pointer or focus lands on it. Reading the note
 * (or simply using the control) is the app's cue to stop marking it.
 *
 * The layer only draws. Which ids are new, and when a read counts, is decided
 * by the app from the registry's seen/used events.
 */
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from "reka-ui"
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import { hints } from "../composables/useHints"
import { lpFollow } from "../composables/scheduler"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { PANEL_FIT, PANEL_SURFACE, POPOVER_ANIM } from "./dropdown"
import PanelScrollbar from "./PanelScrollbar.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"

/** Wording of a hint note. */
export type HintLayerLabels = {
  gotIt: string
  badge: string
}

const props = withDefaults(
  defineProps<{
    /** Ids to mark, most important first. */
    fresh: string[]
    notes: Record<string, HintNote>
    /** At most this many dots at once, so a page full of news stays calm. */
    limit?: number
    labels?: Partial<HintLayerLabels>
    /**
     * Classes for the parts: marker (the button over a control), pulse (its
     * ping ring), dot, panel (the note), title, text, actions (the "Got it" row).
     */
    ui?: UiOverrides<HintLayerPart>
  }>(),
  { limit: 3 },
)

const emit = defineEmits<{ (e: "read", id: string): void }>()

const ui = useUi<HintLayerPart>(
  "hintLayer",
  () => ({
    marker: "pointer-events-auto fixed z-(--z-popover) -translate-x-1/2 -translate-y-1/2 rounded-full p-1",
    pulse: "absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60 motion-reduce:animate-none",
    dot: "relative inline-flex size-2 rounded-full bg-brand ring-2 ring-surface",
    panel: "z-(--z-popover) w-72 rounded-card p-3 text-sm text-ink outline-none",
    title: "flex items-center gap-2 font-medium",
    text: "mt-1.5 text-muted",
    actions: "mt-3 flex justify-end",
  }),
  () => props.ui,
)

const DEFAULT_LABELS: HintLayerLabels = { gotIt: "Got it", badge: "New" }
const labels = useLabels<HintLayerLabels>("hintLayer", DEFAULT_LABELS, () => props.labels)

const OPEN_DELAY_MS = 350

const shown = computed(() => props.fresh.filter((id) => hints.present(id) && props.notes[id]).slice(0, props.limit))
const spots = ref<{ id: string; x: number; y: number }[]>([])
const openId = ref<string | null>(null)
const anchor = shallowRef<Element | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

/*
 * The dots follow their controls (lpFollow): every frame while things move,
 * a scroll or a resize wakes it, and over a still page a look four times a
 * second, nothing while the window is idle. Spots are replaced only when one
 * moved, so a still frame renders nothing.
 */
function measure(): boolean {
  const next = shown.value.flatMap((id) => {
    const el = hints.element(id)
    if (!el) return []
    const r = el.getBoundingClientRect()
    return r.width || r.height ? [{ id, x: r.right, y: r.top }] : []
  })
  const now = spots.value
  if (next.length === now.length && next.every((s, i) => s.id === now[i]!.id && s.x === now[i]!.x && s.y === now[i]!.y)) return false
  spots.value = next
  return true
}

const follower = lpFollow(measure)
const follow = () => shown.value.length && follower.wake()
const halt = follower.stop

watch(
  shown,
  (ids) => {
    if (ids.length) {
      measure()
      follow()
    } else {
      halt()
      spots.value = []
    }
    if (openId.value && !ids.includes(openId.value)) openId.value = null
  },
  { immediate: true },
)

function reveal(id: string) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (!shown.value.includes(id)) return
    anchor.value = hints.element(id)
    openId.value = anchor.value ? id : null
  }, OPEN_DELAY_MS)
}

function read() {
  const id = openId.value
  openId.value = null
  if (id) emit("read", id)
}

let off: (() => void)[] = []
onMounted(() => {
  window.addEventListener("scroll", follow, { capture: true, passive: true })
  window.addEventListener("resize", follow, { passive: true })
  off = [
    () => window.removeEventListener("scroll", follow, { capture: true }),
    () => window.removeEventListener("resize", follow),
    hints.on("hover", (id) => {
      if (shown.value.includes(id)) reveal(id)
    }),
    hints.on("used", (id) => {
      if (!shown.value.includes(id)) return
      clearTimeout(timer)
      if (openId.value === id) openId.value = null
      emit("read", id)
    }),
  ]
})

onBeforeUnmount(() => {
  halt()
  clearTimeout(timer)
  for (const stop of off) stop()
})

const note = computed(() => (openId.value ? props.notes[openId.value] : undefined))

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()
</script>

<template>
  <Teleport :to="portalTo">
    <button
      v-for="spot in spots"
      :key="spot.id"
      type="button"
      :class="ui.marker"
      data-lp-hint-layer
      data-part="marker"
      :style="{ left: `${spot.x}px`, top: `${spot.y}px` }"
      :aria-label="`${labels.badge}: ${notes[spot.id]?.title ?? ''}`"
      @pointerdown.stop
      @pointerenter="reveal(spot.id)"
      @focus="reveal(spot.id)"
      @click="reveal(spot.id)"
    >
      <span class="relative flex size-2">
        <span :class="ui.pulse" data-part="pulse" data-lp-ambient />
        <span :class="ui.dot" data-part="dot" />
      </span>
    </button>
    <PopoverRoot :open="!!openId" @update:open="(value) => !value && (openId = null)">
      <PopoverAnchor v-if="anchor" :reference="anchor" />
      <PopoverPortal :to="portalTo">
        <PopoverContent
          @pointerdown.stop
          @interact-outside="guardOutside"
          @escape-key-down="guardOutside"
          side="bottom"
          :side-offset="8"
          :collision-padding="8"
          :class="[PANEL_SURFACE, POPOVER_ANIM, PANEL_FIT, ui.panel]"
          data-lp-hint-layer
          data-part="panel"
        >
        <PanelScrollbar />
          <p :class="ui.title" data-part="title">
            <LpBadge tone="brand" size="sm">{{ labels.badge }}</LpBadge>
            {{ note?.title }}
          </p>
          <p v-if="note?.text" :class="ui.text" data-part="text">{{ note.text }}</p>
          <div :class="ui.actions" data-part="actions">
            <LpButton size="sm" @click="read">{{ labels.gotIt }}</LpButton>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </Teleport>
</template>
