<script lang="ts">
export default { inheritAttrs: false }

/** The player button's parts, for its `ui` prop, `lpConfig({ ui: { playerButton } })` and `[data-part]` CSS. */
export type PlayerButtonPart = "root" | "dot"
</script>

<script setup lang="ts">
/*
 * One button of a music player, by what it does, for a layout of your own.
 *
 *   <LpPlayerButton action="play" size="lg" />
 *   <LpPlayerButton action="forward" />            15 seconds on (the player's `skipSeconds`)
 *   <LpPlayerButton action="next"><MyIcon /></LpPlayerButton>
 *
 * - Its name, its pressed and disabled states and its key in the tip come
 *   with it; the slot swaps the icon alone.
 * - `variant` is how it gives what it has: the volume over the button or in the
 *   row, the speed as a menu or a press at a time, the queue in a popup, in a
 *   drawer or in the full view (see `PlayerVariant`).
 * - `lyrics`, `queue` and `chapters` with the `view` variant open in the
 *   LpPlayerBar or LpNowPlaying they stand in, and say so (`view`).
 * - The `panel` slot is what a popup or a drawer holds, with the opening, the
 *   focus and the closing kept.
 */
import { computed, defineAsyncComponent } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useAppleKeyboard } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { firstCombo, type PlayerHotkey } from "../composables/usePlayerHotkeys"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import PlayerGlyph, { type PlayerGlyphName } from "./PlayerGlyph.vue"
import { tipOf, usePartScope, usePlace, type PlayerAction, type PlayerVariant, type PlayerSlot } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import PlayGlyph from "./PlayGlyph.vue"
import LpPlayerVolume from "./LpPlayerVolume.vue"
import { FADE, ICON_SWAP } from "./videoMotion"

const PlayerChoice = defineAsyncComponent(() => import("./PlayerChoice.vue"))
const PlayerOpens = defineAsyncComponent(() => import("./PlayerOpens.vue"))

const props = withDefaults(
  defineProps<{
    action: PlayerAction
    /** The player to drive; the app's own by default. */
    player?: AudioPlayer
    size?: "md" | "lg"
    /** How it gives what it has; each action has its own usual one. */
    variant?: PlayerVariant
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, dot (under shuffle and repeat while they are on). */
    ui?: UiOverrides<PlayerButtonPart>
  }>(),
  { size: "md" },
)
const emit = defineEmits<{
  /** Lyrics, queue or chapters were asked for. */
  (e: "view", view: PlayerAction): void
}>()
const slots = defineSlots<{
  /** In place of the icon (the speed's number). */
  default?: PlayerSlot
  /** What pops up or slides in: a slider and presets of your own, another list. */
  panel?: PlayerSlot
}>()

const player = playerOf(props.player)
const place = usePlace()
const scope = usePartScope(player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const large = computed(() => props.size === "lg")
const none = computed(() => !player.entries.value.length)

const VIEWS = new Set<PlayerAction>(["lyrics", "queue", "chapters"])
const MODES = new Set<PlayerAction>(["shuffle", "repeat"])
const variant = computed<PlayerVariant>(() => {
  if (props.variant) return props.variant
  if (props.action === "repeat") return "button"
  // In a full view a list stands beside the cover; in a bar the queue is a glance over it; with neither around, a popup.
  if (VIEWS.has(props.action)) return place && (place.view.value !== null || props.action !== "queue") ? "view" : "popover"
  return "popover"
})
const active = computed(() => {
  if (props.action === "shuffle") return player.shuffle.value
  if (props.action === "repeat") return player.repeat.value !== "off"
  return VIEWS.has(props.action) && place?.view.value === props.action
})
const disabled = computed(() => {
  switch (props.action) {
    case "previous":
      return !player.hasPrevious.value
    case "next":
      return !player.hasNext.value
    case "back":
    case "forward":
      return !player.duration.value
    case "queue":
      return false
    default:
      return none.value
  }
})
const name = computed(() => {
  const t = text.value
  switch (props.action) {
    case "play":
      return player.showsPause.value ? t.pause : t.play
    case "repeat":
      return { off: t.repeat, all: t.repeatAll, one: t.repeatOne }[player.repeat.value]
    case "back":
    case "forward":
      return t[props.action].replace("{seconds}", String(player.skipSeconds))
    case "rate":
      return t.speed
    default:
      return t[props.action]
  }
})
/** The key in the tip, where the player's keys are on. Back and forward step differently on the keys. */
const apple = useAppleKeyboard()
const KEY_OF: Partial<Record<PlayerAction, PlayerHotkey>> = { play: "toggle", previous: "previous", next: "next", shuffle: "shuffle", repeat: "repeat", lyrics: "lyrics", queue: "queue" }
const tip = computed(() => {
  const key = KEY_OF[props.action]
  const combo = key && firstCombo(place?.keys.value[key])
  return tipOf(name.value, combo, apple.value)
})

function press() {
  switch (props.action) {
    case "play":
      return player.toggle()
    case "previous":
      return player.previous()
    case "next":
      return player.next()
    case "back":
      return player.seekBy(-player.skipSeconds)
    case "forward":
      return player.seekBy(player.skipSeconds)
    case "shuffle":
      return player.setShuffle(!player.shuffle.value)
    case "repeat":
      return player.cycleRepeat()
    default:
      place?.show(props.action)
      emit("view", props.action)
  }
}

const glyph = computed<PlayerGlyphName>(() => (props.action === "repeat" && player.repeat.value === "one" ? "repeatOne" : (props.action as PlayerGlyphName)))
const px = computed(() => (MODES.has(props.action) ? (large.value ? 21 : 17) : VIEWS.has(props.action) ? (large.value ? 20 : 18) : large.value ? 28 : 19))
const ui = useUi<PlayerButtonPart>(
  "playerButton",
  () => ({
    root: [
      "relative rounded-pill",
      props.action === "play" ? (large.value ? "size-[min(4rem,max(52px,20cqw))]" : "size-10 any-pointer-coarse:size-11") : large.value ? "size-[min(3rem,max(44px,15cqw))]" : "size-9 any-pointer-coarse:size-11",
      active.value ? (VIEWS.has(props.action) ? "bg-brand-soft text-brand hover:text-brand" : "text-brand hover:text-brand") : "",
    ].join(" "),
    dot: "pointer-events-none absolute bottom-1 start-1/2 size-1 -translate-x-1/2 rounded-full bg-brand transition-[scale] duration-(--duration-fast) rtl:translate-x-1/2 motion-reduce:transition-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const shell = computed(() => ({
  variant: (props.action === "play" ? "solid" : MODES.has(props.action) || VIEWS.has(props.action) ? "muted" : "ghost") as "solid" | "muted" | "ghost",
  square: true,
  class: rootClass.value,
  disabled: disabled.value,
  "aria-label": name.value,
  title: tip.value,
  "data-lp-player-button": "",
  "data-action": props.action,
}))
</script>

<template>
  <LpPlayerVolume v-if="action === 'volume'" :player="player" :size="size" :variant="variant as 'popover'" :labels="labels" :ui="{ button: ui.root }" v-bind="$attrs">
    <template v-if="slots.default" #icon><slot v-bind="scope" /></template>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </LpPlayerVolume>
  <PlayerChoice v-else-if="action === 'rate' || (action === 'repeat' && variant !== 'button')" :kind="action" :variant="variant" :scope="scope" :text="text" :label="name" :button-class="rootClass" :disabled="disabled" v-bind="rest">
    <template v-if="slots.default || action === 'repeat'" #default><slot v-bind="scope"><PlayerGlyph :name="glyph" :size="px" /></slot></template>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </PlayerChoice>
  <PlayerOpens v-else-if="VIEWS.has(action) && variant !== 'view'" :view="action as 'queue'" :side="variant === 'side'" :scope="scope" :text="text" :labels="labels" :button="shell" v-bind="rest">
    <slot v-bind="scope"><PlayerGlyph :name="glyph" :size="px" /></slot>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </PlayerOpens>
  <LpButton v-else v-bind="{ ...shell, ...rest }" :aria-pressed="MODES.has(action) || (place && VIEWS.has(action)) ? active : undefined" @click="press">
    <slot v-bind="scope">
      <PlayGlyph v-if="action === 'play'" :playing="player.showsPause.value" :size="large ? 26 : 17" />
      <Transition v-else v-bind="ICON_SWAP">
        <PlayerGlyph :key="glyph" :name="glyph" :size="px" :seconds="player.skipSeconds" />
      </Transition>
    </slot>
    <span v-if="MODES.has(action)" :class="[ui.dot, active ? '' : 'scale-0']" data-part="dot" aria-hidden="true" />
    <!-- While a track is on its way a ring turns round the play button, which keeps its place. -->
    <Transition v-if="action === 'play'" v-bind="FADE">
      <svg v-if="player.status.value === 'loading'" viewBox="0 0 48 48" class="pointer-events-none absolute -inset-1 size-[calc(100%+0.5rem)] animate-spin text-brand motion-reduce:animate-none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="24" cy="24" r="22.5" stroke-dasharray="36 200" />
      </svg>
    </Transition>
  </LpButton>
</template>
