<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The swipe deck's parts, for its `ui` prop, `lpConfig({ ui: { swipeDeck } })` and `[data-part]` CSS. */
export type SwipeDeckPart = "root" | "deck" | "card" | "stamp" | "empty" | "actions" | "button" | "counter"

/** Wording of LpSwipeDeck. */
export type SwipeDeckLabels = {
  /** The button that sends the top card left: skip, reject, later. */
  left: string
  /** The button that sends it right: keep, accept, yes. */
  right: string
  /** Read out when a card is decided: "{item} — {choice}". */
  decided: string
  /** What shows once every card is decided. */
  done: string
  /** The deck's name. */
  deck: string
}
</script>

<script setup lang="ts" generic="T">
/*
 * One decision at a time, from a stack of cards: triage alerts, review
 * suggestions, sort an import, onboarding "is this you?". The top card is
 * flung left or right; the next one comes up from behind.
 *
 *   <LpSwipeDeck :items="alerts" :item-label="(a) => a.title" @swipe="(a, dir) => …">
 *     <template #default="{ item }">…the card…</template>
 *   </LpSwipeDeck>
 *
 * - Drag the top card: it leans with the pull, and let go past a third of its
 *   width (or flicked fast) it flies off that way; short of that it springs
 *   back. A finger scrolling the page up and down is left alone.
 * - A sideways touchpad swipe (or Shift + wheel) over the deck pulls the top
 *   card the same way: past a third of its width it flies off, short of that
 *   it springs back once the fingers rest; the rest of that swipe is spent,
 *   so its momentum never throws the next card. Up and down stay the page's.
 * - The buttons below and ← → on the focused deck do the same, for a mouse
 *   that would rather not drag and for the keyboard.
 * - `swipe(item, "left" | "right")` per card; `v-model` is how many are done.
 *   The card's tint hints the side while it is dragged (`labels.left/right`
 *   name it).
 * - `#empty` once all are decided. Under reduced motion cards leave at once.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, ref } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { startPointerDrag } from "../composables/pointerDrag"
import { useWheelValue } from "../composables/useWheelValue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    items: T[]
    /** What a screen reader calls a card. */
    itemLabel?: (item: T) => string
    /** Cards visible in the stack behind the top one. */
    depth?: number
    /** Hide the buttons under the deck. */
    hideButtons?: boolean
    labels?: Partial<SwipeDeckLabels>
    /**
     * Classes per part: root, deck (the stack), card, stamp (the side a
     * dragged card leans toward, said on it), empty (the box once all are
     * done), actions (the row of buttons), button (the left / right buttons),
     * counter ("3 / 10").
     */
    ui?: UiOverrides<SwipeDeckPart>
  }>(),
  { depth: 2, hideButtons: false },
)

const done = defineModel<number>({ default: 0 })
const emit = defineEmits<{ (e: "swipe", item: T, direction: "left" | "right"): void }>()

const labels = useLabels<SwipeDeckLabels>(
  "swipeDeck",
  { left: "Skip", right: "Keep", decided: "{item}: {choice}", done: "All done", deck: "Cards" },
  () => props.labels,
)
const sound = useSound()

const remaining = computed(() => props.items.slice(done.value))
const visible = computed(() => remaining.value.slice(0, props.depth + 1))
const top = ref<HTMLElement | null>(null)
const dx = ref(0)
const dy = ref(0)
const dragging = ref(false)
const leaving = ref<"left" | "right" | null>(null)
const announced = useAnnounce()

const nameOf = (item: T) => (props.itemLabel ? props.itemLabel(item) : String(item))

function decide(direction: "left" | "right") {
  const item = remaining.value[0]
  if (item === undefined || leaving.value) return
  leaving.value = direction
  const el = top.value
  const finish = () => {
    leaving.value = null
    dx.value = 0
    dy.value = 0
    announced.say(labels.value.decided.replace("{item}", nameOf(item)).replace("{choice}", direction === "left" ? labels.value.left : labels.value.right))
    emit("swipe", item, direction)
    done.value += 1
  }
  // The last card decided finishes the deck: heard as done, like a checklist completing.
  sound.play(remaining.value.length === 1 ? "success" : direction === "right" ? "toggle-on" : "toggle-off")
  if (!el || prefersReducedMotion()) return finish()
  const width = el.offsetWidth
  const from = `translate(${dx.value}px, ${dy.value}px) rotate(${dx.value / 18}deg)`
  const to = `translate(${(direction === "right" ? 1 : -1) * width * 1.4}px, ${dy.value + 40}px) rotate(${direction === "right" ? 24 : -24}deg)`
  el.animate([{ transform: from, opacity: 1 }, { transform: to, opacity: 0 }], {
    duration: durationToken("duration-slow", 320, el),
    easing: easingToken("ease-emphasized", undefined, el),
    fill: "forwards",
  }).finished.then(finish, finish)
}

const menu = computed<ContextMenuItemDef[]>(() =>
  remaining.value.length
    ? [
        { label: labels.value.left, icon: "lucide:x", onSelect: () => decide("left") },
        { label: labels.value.right, icon: "lucide:check", onSelect: () => decide("right") },
      ]
    : [],
)

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || leaving.value) return
  // A button, link or field on the card keeps its click: capturing the pointer for a drag took it.
  if ((event.target as Element | null)?.closest?.("a, button, input, select, textarea, [data-no-drag]")) return
  const x0 = event.clientX
  const y0 = event.clientY
  let t0 = performance.now()
  let lastX = x0
  let velocity = 0
  let decidedAxis: "x" | "y" | null = event.pointerType === "mouse" ? "x" : null
  dragging.value = true
  startPointerDrag(event, {
    cursor: "grabbing",
    move(e) {
      const ddx = e.clientX - x0
      const ddy = e.clientY - y0
      // A finger that moves up or down first is scrolling the page, not swiping.
      if (!decidedAxis && Math.hypot(ddx, ddy) > 8) decidedAxis = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y"
      if (decidedAxis !== "x") return
      const now = performance.now()
      velocity = (e.clientX - lastX) / Math.max(1, now - t0)
      lastX = e.clientX
      t0 = now
      dx.value = ddx
      dy.value = ddy * 0.3
    },
    end() {
      dragging.value = false
      const width = top.value?.offsetWidth ?? 300
      if (decidedAxis === "x" && (Math.abs(dx.value) > width / 3 || Math.abs(velocity) > 0.8)) decide(dx.value > 0 ? "right" : "left")
      else {
        dx.value = 0
        dy.value = 0
      }
    },
  })
}

/* The wheel: a sideways swipe drags the top card as a hand would (the card goes the way the content scrolls). */
let wheeling = false
let spent = false
const onWheel = useWheelValue({
  enabled: () => remaining.value.length > 0 && (wheeling || !dragging.value),
  page: () => top.value?.offsetWidth ?? 300,
  pixels(delta, axis) {
    if (axis !== "x") return false
    if (spent) return true // the tail of the swipe that threw a card
    if (leaving.value) return false
    wheeling = dragging.value = true
    dx.value -= delta
    if (Math.abs(dx.value) > (top.value?.offsetWidth ?? 300) / 3) {
      spent = true
      wheeling = dragging.value = false
      decide(dx.value > 0 ? "right" : "left")
    }
    return true
  },
  rest() {
    spent = false
    if (!wheeling) return
    wheeling = dragging.value = false
    dx.value = 0
    dy.value = 0
  },
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowLeft") decide("left")
  else if (event.key === "ArrowRight") decide("right")
  else return
  event.preventDefault()
}

/* How sure the drag is about a side, 0–1, for the tint and the label. */
const lean = computed(() => Math.max(-1, Math.min(1, dx.value / 140)))

function cardStyle(i: number) {
  if (i === 0) {
    return {
      transform: `translate(${dx.value}px, ${dy.value}px) rotate(${dx.value / 18}deg)`,
      transition: dragging.value ? "none" : undefined,
      zIndex: 10,
    }
  }
  // Behind: smaller and lower, coming forward as the top card is pulled away.
  const pull = Math.min(1, Math.abs(dx.value) / 160)
  const step = Math.max(0, i - pull)
  return { transform: `translateY(${step * 10}px) scale(${1 - step * 0.05})`, opacity: String(1 - step * 0.25), zIndex: 10 - i }
}

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<HTMLElement | null>(null)
useFocusKeeper(keep)
const ui = useUi<SwipeDeckPart>(
  "swipeDeck",
  () => ({
    root: "flex w-full max-w-sm flex-col items-center gap-4",
    deck: "relative grid w-full outline-none [&>*]:col-start-1 [&>*]:row-start-1 focus-visible:[&>[data-top]]:ring-2 focus-visible:[&>[data-top]]:ring-ring",
    card: "relative select-none overflow-hidden rounded-card border border-line bg-surface-raised shadow-panel transition-[transform,opacity] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    stamp: "pointer-events-none absolute top-4 rounded-control border-2 px-2 py-0.5 text-sm font-bold uppercase",
    empty: "grid min-h-40 place-items-center rounded-card border border-dashed border-line p-6 text-sm text-muted",
    actions: "flex items-center gap-4",
    button: "grid size-12 place-items-center rounded-full border border-line bg-surface-raised shadow-sm outline-none lp-press active:scale-90 focus-visible:ring-2 focus-visible:ring-ring",
    counter: "text-xs tabular-nums text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="keep" v-bind="rest" :class="rootClass" data-lp-swipe-deck data-part="root" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div
      :class="ui.deck"
      data-part="deck"
      role="group"
      :aria-label="labels.deck"
      :aria-roledescription="labels.deck"
      tabindex="0"
      @keydown="onKeydown"
      @wheel="onWheel"
    >
      <div
        v-for="(item, i) in visible"
        :key="done + i"
        :ref="(el) => i === 0 && (top = el as HTMLElement | null)"
        data-part="card"
        :class="[ui.card, i === 0 ? 'cursor-grab touch-pan-y active:cursor-grabbing' : 'pointer-events-none']"
        :style="cardStyle(i)"
        :data-top="i === 0 ? '' : undefined"
        :aria-hidden="i === 0 ? undefined : 'true'"
        data-lp-swipe-card
        @pointerdown="i === 0 && onPointerdown($event)"
      >
        <slot :item="item" :index="done + i" :lean="i === 0 ? lean : 0" />
        <!-- The side the card is leaning toward, said on the card as it is dragged. -->
        <template v-if="i === 0">
          <span
            :class="[ui.stamp, 'start-4 border-danger text-danger']"
            data-part="stamp"
            :style="{ opacity: Math.max(0, -lean), rotate: '-12deg' }"
            aria-hidden="true"
          >{{ labels.left }}</span>
          <span
            :class="[ui.stamp, 'end-4 border-action text-action']"
            data-part="stamp"
            :style="{ opacity: Math.max(0, lean), rotate: '12deg' }"
            aria-hidden="true"
          >{{ labels.right }}</span>
        </template>
      </div>
      <div v-if="!remaining.length" :class="ui.empty" data-part="empty">
        <slot name="empty">{{ labels.done }}</slot>
      </div>
    </div>
    <!-- The buttons fold away and back with `hideButtons` (and once the deck
         runs out), taking the gap above them along (pulled back by the
         negative margin), so the deck's box settles without a last jump. -->
    <LpCollapse :open="!hideButtons && remaining.length > 0" class="-mt-4">
    <div class="pt-4">
    <div :class="ui.actions" data-part="actions">
      <button
        type="button"
        :class="[ui.button, 'text-danger hover:bg-danger-soft']"
        data-part="button"
        :aria-label="labels.left"
        @click="decide('left')"
      >
        <LpIcon name="lucide:x" :size="20" />
      </button>
      <span :class="ui.counter" aria-hidden="true" data-part="counter">{{ done + 1 }} / {{ items.length }}</span>
      <button
        type="button"
        :class="[ui.button, 'text-action hover:bg-action-soft']"
        data-part="button"
        :aria-label="labels.right"
        @click="decide('right')"
      >
        <LpIcon name="lucide:check" :size="20" />
      </button>
    </div>
    </div>
    </LpCollapse>
    <LpLiveRegion :text="announced.text" />
      </div>
    </LpContextMenu>
  </div>
</template>
