<script lang="ts">
/** The rolling text's parts, for its `ui` prop, `lpConfig({ ui: { rollingText } })` and `[data-part]` CSS. */
export type RollingTextPart = "root" | "column" | "text"
</script>

<script setup lang="ts">
/*
 * Text that CHANGES rather than being replaced.
 *
 * Swapping a label in place gives the reader nothing: they see the new value
 * and have no idea it used to be something else. Moving the old one out while
 * the new one arrives makes the change itself visible — which is the whole
 * point in a spot that updates while being watched: a donut's centre following
 * the hovered slice, a live counter's caption, a status line.
 *
 * Two motions, because they say different things:
 *
 *   "slide" — the old line leaves upward, the new one arrives from below (or
 *     the reverse, per `direction`). Reads as a reel advancing: same kind of
 *     thing, next item. The default.
 *   "flip"  — the box turns on its X axis, the old face rotating away and the
 *     new one turning in behind it. Reads as one object showing another side;
 *     heavier, so it suits a headline that changes rarely.
 *
 *   <LpRollingText :value="label" />
 *   <LpRollingText :value="status" mode="flip" />
 *   <LpRollingText :value="count" :stagger="60" direction="up" />   a counter
 *
 * `stagger` turns the line into columns, one per character counted from the
 * end: only a column whose character changed rolls, and each changed column
 * rolls a beat after the changed one to its right (19 → 20: the 9 goes first,
 * then the 1). For a count that moves by small steps, where an odometer
 * would be too much (LpLikeButton's).
 */
import { paced } from "../composables/motionLevel"
import { computed, onMounted, ref, useSlots, watch } from "vue"
import { splitChange } from "./rolling"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** The text. A change to this is what triggers the transition. */
    value: string | number
    mode?: "slide" | "flip"
    /** Which way "slide" travels. `up` moves the old text up and out. */
    direction?: "up" | "down"
    /** Milliseconds. 0 changes the text in place, with no frame of the old one left. */
    duration?: number
    /**
     * Alignment inside the clipped box, for when the two values differ in
     * width — a value that grows shouldn't shove its neighbours.
     */
    align?: "start" | "center" | "end"
    /** Wrap to the available width instead of keeping a single line. */
    wrap?: boolean
    /**
     * Roll per character: only the characters that changed move, each this
     * many ms after the changed one to its right. 0 rolls the changed run as
     * one piece. Ignored with a slot or `wrap`.
     */
    stagger?: number
    /**
     * Classes per part: root (the clipped box), column (a rolling column of a
     * per-character or partial roll), text (the text that rolls in and out).
     */
    ui?: UiOverrides<RollingTextPart>
  }>(),
  { mode: "slide", direction: "up", duration: 320, align: "center" },
)

/* The key is what makes Vue treat a new value as a new element rather than a
   text patch — without it there is nothing to transition between. */
const key = computed(() => String(props.value))

/*
 * Only what changed rolls. "Valid for 2:54" turning into "2:53" rolled every
 * word of the line once a second (a countdown badge), so the whole badge
 * flickered; now "Valid for 2:5" stays and the "4" rolls to "3". With a slot
 * of its own, or wrapping text, the whole value rolls as before.
 */
const slots = useSlots()
const partial = computed(() => !slots.default && !props.wrap)
const parts = ref({ head: "", mid: String(props.value), tail: "" })
watch(
  () => String(props.value),
  (next, was) => (parts.value = splitChange(was, next)),
)
const midKey = computed(() => `${parts.value.head.length}:${parts.value.mid}`)

/*
 * Per-character columns, keyed by their place from the END, so a number that
 * grows a digit keeps its ones column the ones column. The delay is the
 * column's rank among the CHANGED ones, not its place: 10 → 20 rolls the 2 at
 * once rather than after a beat for the 0 that never moved. It sits on the
 * column as a variable, so the leaving glyph (no longer patched by Vue) still
 * reads the current change's delay.
 */
const columnar = computed(() => partial.value && (props.stagger ?? 0) > 0)
const previous = ref(String(props.value))
watch(
  () => String(props.value),
  (_next, was) => (previous.value = was),
)
const columns = computed(() => {
  const now = [...String(props.value)]
  const was = [...previous.value]
  let rank = 0
  const out = now.map((ch, i) => {
    const place = now.length - 1 - i
    return { place, ch, changed: was[was.length - 1 - place] !== ch, delay: 0 }
  })
  for (let i = out.length - 1; i >= 0; i--) if (out[i].changed) out[i].delay = rank++ * (props.stagger ?? 0)
  return out
})
// A column that appears later (99 → 100) rolls in; the ones there at first just are.
const ready = ref(false)
onMounted(() => (ready.value = true))

const name = computed(() =>
  props.mode === "flip" ? "lp-roll-flip" : `lp-roll-${props.direction}`,
)

// In pieces, a number on a right-to-left page would be laid out from its last digit: "1:20" as "02:1".
const ltr = computed(() => partial.value && !/[\u0590-\u08ff\ufb1d-\ufeff]/.test(String(props.value)))
const justify = computed(
  () =>
    ({ start: ltr.value ? "justify-start rtl:justify-end" : "justify-start", center: "justify-center", end: ltr.value ? "justify-end rtl:justify-start" : "justify-end" })[props.align],
)

const ui = useUi<RollingTextPart>(
  "rollingText",
  () => ({
    // On several lines it hangs from its first one, which is what a label beside it lines up with.
    root: `lp-roll relative inline-flex overflow-hidden ${props.wrap ? "align-baseline" : "align-bottom"}`,
    column: "relative inline-flex overflow-hidden",
    text: "lp-roll__item",
  }),
  () => props.ui,
)

const style = computed(() => ({
  "--lp-roll-duration": `${paced(props.duration)}ms`,
  // The leaving copy is taken out of flow so both can occupy the same line;
  // without this the box would grow to hold two lines mid-transition.
  "--lp-roll-perspective": props.mode === "flip" ? "300px" : "none",
}))
</script>

<template>
  <span
    :class="[ui.root, justify, wrap && 'lp-roll--wrap']"
    :style="style"
    :dir="ltr ? 'ltr' : undefined"
    data-lp-rolling-text
    data-part="root"
  >
    <template v-if="columnar">
      <span
        v-for="col in columns"
        :key="col.place"
        :class="['lp-roll__col', ui.column]"
        data-part="column"
        :style="{ '--lp-roll-delay': `${col.delay}ms` }"
      >
        <Transition :name="name" :css="duration > 0" :appear="ready">
          <span :key="col.ch" :class="[ui.text, 'lp-roll__item--pre lp-roll__item--whole']" data-part="text">{{ col.ch }}</span>
        </Transition>
      </span>
    </template>
    <template v-else-if="partial">
      <span v-if="parts.head" class="whitespace-pre">{{ parts.head }}</span>
      <span :class="ui.column" data-part="column">
        <Transition :name="name" :css="duration > 0">
          <span :key="midKey" :class="[ui.text, 'lp-roll__item--pre', !/\p{L}/u.test(parts.mid) && 'lp-roll__item--whole']" data-part="text">{{ parts.mid }}</span>
        </Transition>
      </span>
      <span v-if="parts.tail" class="whitespace-pre">{{ parts.tail }}</span>
    </template>
    <Transition v-else :name="name" :css="duration > 0">
      <span :key="key" :class="ui.text" data-part="text">
        <slot :value="value">{{ value }}</slot>
      </span>
    </Transition>
  </span>
</template>

<style>
/*
 * Unscoped on purpose: the transition classes are applied to the element Vue
 * clones during the leave phase, which a scoped attribute selector doesn't
 * reliably reach. Everything is namespaced under .lp-roll instead.
 */
.lp-roll {
  perspective: var(--lp-roll-perspective);
}

.lp-roll__item {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  backface-visibility: hidden;
}

/*
 * A rolled piece of a line keeps its spaces: "3/20" to "3 / 20" rolls " / ",
 * and a single space in a column of its own is a character too. A utility
 * such as whitespace-pre would lose to the rule above (this sheet is not in a
 * layer), so the item says it itself.
 */
.lp-roll__item--pre {
  white-space: pre;
}

.lp-roll--wrap {
  max-width: 100%;
}

.lp-roll--wrap .lp-roll__item {
  white-space: normal;
  overflow-wrap: anywhere;
}

/* A column waits its turn: both the glyph leaving and the one arriving. */
.lp-roll__col > .lp-roll__item {
  transition-delay: var(--lp-roll-delay, 0ms);
}

/*
 * One character, or a piece of a figure: while the column's width follows it, a
 * tight place cut it to "…", and a figure read "3…%" halfway through a change.
 * Words still end in an ellipsis where they do not fit.
 */
.lp-roll__item--whole {
  text-overflow: clip;
}

/* The outgoing copy leaves the flow so the incoming one keeps the baseline. */
.lp-roll-up-leave-active,
.lp-roll-down-leave-active,
.lp-roll-flip-leave-active {
  position: absolute;
  inset: 0;
}

.lp-roll-up-enter-active,
.lp-roll-up-leave-active,
.lp-roll-down-enter-active,
.lp-roll-down-leave-active {
  transition:
    transform var(--lp-roll-duration) var(--ease-emphasized),
    opacity var(--lp-roll-duration) var(--ease-emphasized);
}

.lp-roll-up-enter-from {
  transform: translateY(100%);
  opacity: 0;
}
.lp-roll-up-leave-to {
  transform: translateY(-100%);
  opacity: 0;
}

.lp-roll-down-enter-from {
  transform: translateY(-100%);
  opacity: 0;
}
.lp-roll-down-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

.lp-roll-flip-enter-active,
.lp-roll-flip-leave-active {
  transition:
    transform var(--lp-roll-duration) var(--ease-emphasized),
    opacity calc(var(--lp-roll-duration) * 0.6) linear;
  transform-origin: center center;
}

/* Quarter turns, not halves: the two faces meet edge-on at the midpoint, so
   the box reads as turning rather than as one label briefly vanishing. */
.lp-roll-flip-enter-from {
  transform: rotateX(-90deg);
  opacity: 0;
}
.lp-roll-flip-leave-to {
  transform: rotateX(90deg);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .lp-roll-up-enter-active,
  .lp-roll-up-leave-active,
  .lp-roll-down-enter-active,
  .lp-roll-down-leave-active,
  .lp-roll-flip-enter-active,
  .lp-roll-flip-leave-active {
    transition: none;
  }
}
</style>
