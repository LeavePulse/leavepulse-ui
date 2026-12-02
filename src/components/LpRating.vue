<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpRating. `{value}` and `{max}` are numbers. */
export type RatingLabels = {
  /** The group's name when the app gives none. */
  rating: string
  /** One choice: "3 of 5". */
  value: string
  /** The read-only reading: "Rated 4.5 of 5". */
  readonly: string
  /** The right-click menu's item that takes the rating back to none. */
  clear: string
}

/** The rating's parts, for its `ui` prop, `lpConfig({ ui: { rating } })` and `[data-part]` CSS. */
export type RatingPart = "root" | "stars" | "star" | "glyph" | "empty" | "fill" | "text"
</script>

<script setup lang="ts">
/*
 * A score out of a few stars: how a release went, how good an answer was,
 * a review. The stars fill up to the pointer while it hovers, so the person
 * sees the score before giving it, and the chosen star pops as it lands.
 *
 *   <LpRating v-model="score" />
 *   <LpRating v-model="score" half :texts="['Awful', 'Bad', 'Fine', 'Good', 'Great']" />
 *   <LpRating :model-value="4.5" readonly size="sm" />
 *
 * - `half` takes halves: the left half of a star is the half point (the
 *   right half in a right-to-left page).
 * - A press on the score already given clears it (`clearable`, on by default).
 * - `texts` names each whole score; the name of the one hovered or given
 *   shows beside the stars.
 * - `icon` swaps the star (a heart, a flame); `tone` colours it.
 * - A radio group to the keyboard: arrows step (a half with `half`), Home
 *   and End go to the ends, 0 clears. Read-only, it is one image with the
 *   score as its name. `name` adds a hidden input for a form.
 */
import { useSound } from "../sound/useSound"
import { computed, ref } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { nodeWindow } from "../composables/useView"
import { matchesCombo } from "../composables/useHotkeys"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import { toneLook, type ToneName } from "./tone"

const props = withDefaults(
  defineProps<{
    max?: number
    half?: boolean
    readonly?: boolean
    disabled?: boolean
    clearable?: boolean
    /** A name per whole score, from 1. */
    texts?: string[]
    icon?: string
    tone?: ToneName
    size?: "sm" | "md" | "lg"
    /** For a form: a hidden input carrying the score. */
    name?: string
    label?: string
    labels?: Partial<RatingLabels>
    /**
     * Class overrides per part: root, stars (the row of stars), star (one star's
     * button), glyph (the icon-sized frame of a star), empty (the dim star under the
     * fill), fill (the coloured part, clipped to the score), text (the word for the score).
     */
    ui?: UiOverrides<RatingPart>
  }>(),
  { max: 5, clearable: true, icon: "lucide:star", tone: "warning", size: "md", ui: undefined },
)

const model = defineModel<number>({ default: 0 })
const labels = useLabels<RatingLabels>(
  "rating",
  { rating: "Rating", value: "{value} of {max}", readonly: "Rated {value} of {max}", clear: "Clear rating" },
  () => props.labels,
)

const hover = ref<number | null>(null)
const shown = computed(() => hover.value ?? model.value)
const stepSize = computed(() => (props.half ? 0.5 : 1))
const interactive = computed(() => !props.readonly && !props.disabled)
const menu = computed<ContextMenuItemDef[]>(() => (interactive.value ? [{ label: labels.value.clear, icon: "lucide:eraser", disabled: !model.value, onSelect: () => (model.value = 0) }] : []))
const text = computed(() => {
  const at = Math.ceil(shown.value)
  return at > 0 ? props.texts?.[at - 1] : undefined
})

/* How much of star i (from 1) is filled: 0, 0.5 or 1. */
const fill = (i: number) => Math.max(0, Math.min(1, shown.value - (i - 1)))

function valueAt(event: PointerEvent | MouseEvent, i: number) {
  // A click made by Space or Enter (detail 0) has no position: it is the whole star.
  if (!props.half || (event.type === "click" && event.detail === 0)) return i
  const el = event.currentTarget as HTMLElement
  const box = el.getBoundingClientRect()
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const x = (event.clientX - box.left) / box.width
  const firstHalf = rtl ? x > 0.5 : x < 0.5
  return firstHalf ? i - 0.5 : i
}

/* The star that just landed pops; the stars before it fill in a quick wave. */
const landed = ref(0)
const sound = useSound()
const wave = ref(0)
function set(value: number) {
  if (!interactive.value) return
  const next = props.clearable && value === model.value ? 0 : value
  // A star landing pops, as a reaction does; taking the rating back is the toggle going off.
  sound.play(next ? "pop" : "toggle-off")
  model.value = next
  landed.value = Math.ceil(next)
  wave.value++
  // The pop plays now, not when the pointer leaves: the hover preview steps
  // aside until the pointer moves on to another star.
  hover.value = null
  settledAt = value
}
let settledAt: number | null = null

function onKeydown(event: KeyboardEvent) {
  if (!interactive.value) return
  const el = event.currentTarget as HTMLElement
  const rtl = nodeWindow(el).getComputedStyle(el).direction === "rtl"
  const up = ["ArrowUp", rtl ? "ArrowLeft" : "ArrowRight"]
  const down = ["ArrowDown", rtl ? "ArrowRight" : "ArrowLeft"]
  let next: number | null = null
  if (up.includes(event.key)) next = Math.min(props.max, model.value + stepSize.value)
  else if (down.includes(event.key)) next = Math.max(stepSize.value, model.value - stepSize.value)
  else if (event.key === "Home") next = stepSize.value
  else if (event.key === "End") next = props.max
  else if (matchesCombo(event, "0") || event.key === "Delete" || event.key === "Backspace") next = 0
  if (next === null) return
  event.preventDefault()
  // Keys step through the stars as detents.
  if (next !== model.value) sound.play(next ? "tick" : "toggle-off")
  model.value = next
  landed.value = Math.ceil(next)
  wave.value++
  // Focus follows the checked star, as in any radio group.
  const star = el.querySelector<HTMLElement>(`[data-star="${Math.max(1, Math.ceil(next))}"]`)
  star?.focus()
}

const ICON = { sm: 14, md: 20, lg: 28 } as const
const color = computed(() => toneLook(props.tone).color)
const groupName = computed(() => props.label ?? labels.value.rating)

const ui = useUi<RatingPart>(
  "rating",
  () => ({
    root: "inline-flex items-center gap-2",
    stars: "inline-flex items-center gap-0.5 lp-state",
    star: "relative inline-grid rounded-inner p-0.5 outline-none transition-[scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
    glyph: "relative inline-grid",
    empty: "text-ink/15",
    fill: "absolute inset-y-0 start-0 overflow-hidden",
    text: "text-sm text-muted-strong",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-rating data-part="root" :data-value="model" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div
      v-if="readonly"
      role="img"
      :aria-label="labels.readonly.replace('{value}', String(model)).replace('{max}', String(max))"
      :class="ui.stars"
      data-part="stars"
    >
      <span v-for="i in max" :key="i" :class="ui.glyph" data-part="glyph" aria-hidden="true">
        <LpIcon :name="icon" :size="ICON[size]" :class="ui.empty" data-part="empty" />
        <span :class="ui.fill" data-part="fill" :style="{ width: `${fill(i) * 100}%`, color }">
          <LpIcon :name="icon" :size="ICON[size]" class="[&_*]:fill-current" />
        </span>
      </span>
    </div>
    <div
      v-else
      role="radiogroup"
      :aria-label="groupName"
      :aria-disabled="disabled ? 'true' : undefined"
      :class="[ui.stars, disabled ? 'opacity-55' : '']"
      data-part="stars"
      @pointerleave="(hover = null), (settledAt = null)"
      @keydown="onKeydown"
    >
      <button
        v-for="i in max"
        :key="i"
        type="button"
        role="radio"
        :data-star="i"
        :aria-checked="Math.ceil(model) === i ? 'true' : 'false'"
        :aria-label="labels.value.replace('{value}', String(Math.ceil(model) === i ? model : i)).replace('{max}', String(max)) + (texts?.[i - 1] ? ` — ${texts[i - 1]}` : '')"
        :tabindex="(Math.ceil(model) || 1) === i && !disabled ? 0 : -1"
        :disabled="disabled"
        data-part="star"
        :class="[ui.star, interactive ? 'cursor-pointer hover:scale-110 active:scale-95' : '']"
        @pointermove="interactive && valueAt($event, i) !== settledAt && ((settledAt = null), (hover = valueAt($event, i)))"
        @click="set(valueAt($event, i))"
      >
        <!-- Sized to the icon, so a half fill is half the star, not half the button. -->
        <span :class="ui.glyph" data-part="glyph">
          <LpIcon :name="icon" :size="ICON[size]" :class="ui.empty" data-part="empty" />
          <span
            :key="`${i}:${wave}`"
            data-part="fill"
            :class="[ui.fill, 'transition-[width] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none', hover === null && wave && i <= landed ? 'lp-rating-wave' : '', hover === null && wave && i === landed ? 'lp-rating-pop' : '']"
            :style="{ width: `${fill(i) * 100}%`, color, animationDelay: `${(i - 1) * 35}ms` }"
          >
            <LpIcon :name="icon" :size="ICON[size]" class="[&_*]:fill-current" />
          </span>
        </span>
      </button>
    </div>
    <Transition
      mode="out-in"
      enter-active-class="transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      enter-from-class="opacity-0 translate-y-0.5"
      leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <span v-if="text" :key="text" :class="ui.text" data-part="text" aria-hidden="true">{{ text }}</span>
    </Transition>
    <input v-if="name" type="hidden" :name="name" :value="model" />
      </div>
    </LpContextMenu>
  </div>
</template>

<style>
.lp-rating-wave {
  animation: lp-rating-wave var(--duration-medium) var(--ease-settle) both;
}
.lp-rating-pop {
  animation: lp-rating-pop var(--duration-slow) var(--ease-settle) both;
}
@keyframes lp-rating-wave {
  from {
    opacity: 0.3;
    scale: 0.7;
  }
}
@keyframes lp-rating-pop {
  0% {
    scale: 0.6;
  }
  55% {
    scale: 1.3;
  }
  100% {
    scale: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-rating-wave,
  .lp-rating-pop {
    animation: none;
  }
}
</style>
