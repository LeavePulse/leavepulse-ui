<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpReactions. */
export type ReactionsLabels = {
  /** The add button's name. */
  add: string
  /** A pill's name: "{emoji} {count}, reacted by you" is built from these. */
  count: string
  mine: string
  /** The group's name. */
  group: string
}

/** One reaction under a message or a post. */
export interface Reaction {
  emoji: string
  count: number
  /** The viewer is among those who reacted. */
  mine?: boolean
  /** Who reacted, for the tooltip (the first few). */
  people?: string[]
}
</script>

<script setup lang="ts">
/*
 * Reactions under a message, a post, a changelog entry: a pill per emoji with
 * its count, the viewer's own ones lit, and a button to add one from a short
 * palette.
 *
 *   <LpReactions :items="reactions" @toggle="react" />
 *
 * - Controlled: a press emits `toggle(emoji, on)` and the app updates `items`
 *   (and its server). A new pill pops in, the count rolls, and a reaction the
 *   viewer adds floats a copy of its emoji up and away.
 * - `choices` is the palette the add button offers; one already on the list
 *   just toggles it. `max` caps how many different emoji a list may hold.
 * - The pill's tooltip names who reacted (`people`).
 * - Pills are toggle buttons (`aria-pressed`); the palette is a grid of
 *   buttons in a popover.
 */
import { arrowFocus } from "../composables/spatialNav"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, ref } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useSound } from "../sound/useSound"
import LpIcon from "./LpIcon.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpPopover from "./LpPopover.vue"
import LpTooltip from "./LpTooltip.vue"

const props = withDefaults(
  defineProps<{
    items: Reaction[]
    /** What the add button offers. */
    choices?: string[]
    /** Most different emoji the list may hold; the add button goes at the cap. */
    max?: number
    disabled?: boolean
    size?: "sm" | "md"
    labels?: Partial<ReactionsLabels>
  }>(),
  { choices: () => ["👍", "❤️", "😂", "🎉", "😮", "😢", "🔥", "👀"], max: 20, size: "md" },
)

const emit = defineEmits<{
  /** The viewer added (`on`) or took back a reaction. */
  (e: "toggle", emoji: string, on: boolean): void
}>()

const labels = useLabels<ReactionsLabels>(
  "reactions",
  { add: "Add reaction", count: "{emoji} {count}", mine: "including you", group: "Reactions" },
  () => props.labels,
)

const shown = computed(() => props.items.filter((r) => r.count > 0))
const canAdd = computed(() => !props.disabled && shown.value.length < props.max)
const pickerOpen = ref(false)
const sound = useSound()

function toggle(emoji: string, origin: HTMLElement | null) {
  if (props.disabled) return
  const current = props.items.find((r) => r.emoji === emoji)
  const on = !current?.mine
  if (on && origin) float(emoji, origin)
  if (on) sound.play("pop")
  emit("toggle", emoji, on)
}

function pick(emoji: string) {
  pickerOpen.value = false
  // It rises from its pill, or from the add button for a reaction not on the list yet.
  const from = (selector: string) => root.value?.querySelector<HTMLElement>(selector) ?? null
  toggle(emoji, from(`[data-emoji="${CSS.escape(emoji)}"]`) ?? from("[data-lp-reactions-add]"))
}

/* A copy of the emoji rising off the pill: the reaction was sent. */
const root = ref<HTMLElement | null>(null)
function float(emoji: string, origin: HTMLElement) {
  const host = root.value
  if (!host || prefersReducedMotion()) return
  const doc = host.ownerDocument
  const ghost = doc.createElement("span")
  ghost.textContent = emoji
  ghost.setAttribute("aria-hidden", "true")
  const a = origin.getBoundingClientRect()
  const b = host.getBoundingClientRect()
  Object.assign(ghost.style, {
    position: "absolute",
    left: `${a.left - b.left + 8}px`,
    top: `${a.top - b.top}px`,
    pointerEvents: "none",
    fontSize: "1.1em",
    zIndex: "20",
  })
  host.append(ghost)
  const drift = (Math.random() - 0.5) * 24
  ghost
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${drift / 2}px, -22px) scale(1.35)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${drift}px, -42px) scale(0.9)`, opacity: 0 },
      ],
      // Twice the slow step: the emoji has to be seen leaving, not just gone.
      { duration: durationToken("duration-slow", 320, host) * 2, easing: easingToken("ease-emphasized", undefined, host) },
    )
    .finished.finally(() => ghost.remove())
}

function pillName(r: Reaction) {
  const base = labels.value.count.replace("{emoji}", r.emoji).replace("{count}", String(r.count))
  return r.mine ? `${base}, ${labels.value.mine}` : base
}

const PILL = {
  sm: "h-6 gap-1 px-1.5 text-xs",
  md: "h-7 gap-1.5 px-2 text-sm",
} as const

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
useFocusKeeper(root)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative flex flex-wrap items-center gap-1.5")
</script>

<template>
  <div ref="root" v-bind="rest" :class="rootClass" role="group" :aria-label="labels.group" data-lp-reactions>
    <TransitionGroup
      enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
      enter-from-class="scale-50 opacity-0"
      leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] ease-out motion-reduce:transition-none"
      leave-to-class="scale-75 opacity-0"
      move-class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]"
    >
      <span v-for="r in shown" :key="r.emoji" class="inline-flex">
      <LpTooltip :content="r.people?.length ? r.people.join(', ') : undefined" :disabled="!r.people?.length">
        <button
          type="button"
          class="lp-tap inline-flex select-none items-center rounded-full border font-medium tabular-nums transition-[background-color,border-color,color,scale] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] active:scale-90 motion-reduce:active:scale-100 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55"
          :class="[
            PILL[size],
            r.mine ? 'border-brand/60 bg-brand/15 text-brand' : 'border-line bg-surface-soft text-muted-strong hover:border-line-strong',
          ]"
          :aria-pressed="r.mine ? 'true' : 'false'"
          :disabled="disabled"
          :data-emoji="r.emoji"
          @click="toggle(r.emoji, $event.currentTarget as HTMLElement)"
        >
          <span class="leading-none" aria-hidden="true">{{ r.emoji }}</span>
          <LpNumberFlow :value="r.count" :duration="320" aria-hidden="true" />
          <!-- The name as text rather than aria-label: the visible emoji and count are in it. -->
          <span class="sr-only">{{ pillName(r) }}</span>
        </button>
      </LpTooltip>
      </span>
    </TransitionGroup>

    <LpPopover v-if="canAdd" v-model:open="pickerOpen" side="top" panel-class="w-auto p-1.5" :aria-label="labels.add">
      <template #trigger>
        <button
          type="button"
          class="lp-tap inline-grid place-items-center rounded-full border border-dashed border-line text-muted transition-[color,border-color,scale] duration-[var(--duration-fast)] hover:border-line-strong hover:text-ink active:scale-90 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="size === 'sm' ? 'size-6' : 'size-7'"
          :aria-label="labels.add"
          data-lp-reactions-add
        >
          <LpIcon name="lucide:smile-plus" :size="size === 'sm' ? 13 : 15" />
        </button>
      </template>
      <!-- Arrows walk the emoji as a grid (Tab still goes through them in order). -->
      <div class="grid grid-cols-4 gap-0.5" @keydown="arrowFocus($event, $event.currentTarget as HTMLElement)">
        <button
          v-for="(emoji, i) in choices"
          :key="emoji"
          type="button"
          class="grid size-9 place-items-center rounded-control text-lg transition-[background-color,scale] duration-[var(--duration-fast)] ease-[var(--ease-settle)] hover:scale-125 hover:bg-ink/[0.06] active:scale-95 outline-none focus-visible:bg-ink/[0.08] focus-visible:ring-2 focus-visible:ring-ring animate-[rise-in_var(--duration-medium)_var(--ease-emphasized)_both] [--rise:6px] motion-reduce:animate-none"
          :style="{ animationDelay: `${i * 18}ms` }"
          :aria-pressed="items.some((r) => r.emoji === emoji && r.mine) ? 'true' : 'false'"
          @click="pick(emoji)"
        >
          {{ emoji }}
        </button>
      </div>
    </LpPopover>
  </div>
</template>
