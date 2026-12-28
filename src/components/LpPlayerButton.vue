<script lang="ts">
export default { inheritAttrs: false }

/** The player button's parts, for its `ui` prop, `lpConfig({ ui: { playerButton } })` and `[data-part]` CSS. */
export type PlayerButtonPart = "root" | "row" | "icon" | "ring" | "dot" | "panel" | "body" | "heading"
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
import { computed, defineAsyncComponent, defineComponent, getCurrentInstance, h, type Component } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useAppleKeyboard } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { firstCombo, type PlayerHotkey } from "../composables/usePlayerHotkeys"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import PlayerGlyph, { type PlayerGlyphName } from "./PlayerGlyph.vue"
import { hasVariant, SPEED_BUTTON, WIDEST_SPEED, tipOf, usePartScope, usePlace, type PlayerAction, type PlayerVariant, type PlayerSlot } from "./playerParts"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import PlayGlyph from "./PlayGlyph.vue"
import LpPlayerVolume from "./LpPlayerVolume.vue"
import { FADE, ICON_SWAP } from "./videoMotion"

/* While its code is on the way a button's place is held, so nothing beside it moves when it comes. */
const Held = defineComponent(() => {
  const given = getCurrentInstance()?.parent?.vnode.props ?? {}
  const rate = given.kind === "rate"
  return () => h(LpButton, { variant: "muted", square: !rate, disabled: true, "aria-label": given.label ?? given.button?.["aria-label"], class: ["invisible", given["root-class"] ?? given.button?.class, rate ? SPEED_BUTTON : ""] }, () => (rate ? WIDEST_SPEED : ""))
}, { inheritAttrs: false })
const later = <T extends Component>(loader: () => Promise<{ default: T }>) => defineAsyncComponent({ loader, delay: 0, loadingComponent: Held }) as unknown as T
const PlayerChoice = later(() => import("./PlayerChoice.vue"))
const PlayerOpens = later(() => import("./PlayerOpens.vue"))

const props = withDefaults(
  defineProps<{
    action: PlayerAction
    /** The player to drive; the app's own by default. */
    player?: AudioPlayer
    size?: "md" | "lg"
    /** How it gives what it has; each action has its own usual one. */
    variant?: PlayerVariant
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root (the button), row (the strip of the `row` variant, in its place), icon, ring (round the play button while a track is on its way), dot (under shuffle and repeat while they are on), panel (what pops up or slides in), body (what a popup's list or lyrics stand in, its height), heading (its title). */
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
/** The way it is drawn: the one asked for where the action has it, else its own. */
const way = computed<PlayerVariant>(() => {
  if (hasVariant(props.action, props.variant)) return props.variant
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
const ui = useUi<PlayerButtonPart>(
  "playerButton",
  () => ({
    // The volume's own button has a look of its own to start from.
    root: props.action === "volume" ? "" : [
      "relative rounded-pill",
      props.action === "play" ? (large.value ? "size-[min(4rem,max(52px,20cqw))]" : "size-10 any-pointer-coarse:size-11") : large.value ? "size-[min(3rem,max(44px,15cqw))]" : "size-9 any-pointer-coarse:size-11",
    ].join(" "),
    row: "",
    // So many pixels on the kit's own buttons, larger on a larger one, smaller on a smaller one.
    icon:
      props.action === "volume" ? ""
      : props.action === "play" ? (large.value ? "size-[min(max(26px,40%),72%)]" : "size-[min(max(17px,38%),68%)]")
      : MODES.has(props.action) ? (large.value ? "size-[min(max(21px,43%),72%)]" : "size-[min(max(17px,38%),68%)]")
      : VIEWS.has(props.action) ? (large.value ? "size-[min(max(20px,41%),72%)]" : "size-[min(max(18px,40%),68%)]")
      : large.value ? "size-[min(max(28px,58%),72%)]" : "size-[min(max(19px,43%),68%)]",
    ring: "pointer-events-none absolute -inset-1 size-[calc(100%+0.5rem)] animate-spin text-brand motion-reduce:animate-none",
    panel: "",
    body: "",
    heading: "",
    dot: "pointer-events-none absolute bottom-1 start-1/2 size-1 -translate-x-1/2 rounded-full bg-brand transition-[scale] duration-(--duration-fast) rtl:translate-x-1/2 motion-reduce:transition-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => (way.value === "row" && props.action !== "volume" ? ui.value.row : ui.value.root))
/* `data-variant` on it is the kit button's own look; how it opens is said beside it. */
const state = computed(() => ({
  "data-lp-player-button": "",
  "data-part": "root",
  "data-action": props.action,
  "data-size": props.size,
  "data-player-variant": way.value,
}))
const shell = computed(() => ({
  ...state.value,
  variant: (props.action === "play" ? "solid" : MODES.has(props.action) || VIEWS.has(props.action) ? "muted" : "ghost") as "solid" | "muted" | "ghost",
  square: true,
  class: rootClass.value,
  disabled: disabled.value,
  "aria-label": name.value,
  title: tip.value,
}))
</script>

<template>
  <LpPlayerVolume v-if="action === 'volume'" :player="player" :size="size" :variant="way as 'popover'" :labels="labels" :ui="{ button: rootClass, icon: ui.icon, panel: ui.panel }" v-bind="rest">
    <template v-if="slots.default" #icon><slot v-bind="scope" /></template>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </LpPlayerVolume>
  <PlayerChoice v-else-if="action === 'rate' || (action === 'repeat' && way !== 'button')" :kind="action" :variant="way" :scope="scope" :text="text" :label="name" :root-class="rootClass" :panel-class="ui.panel" :disabled="disabled" v-bind="{ ...state, ...rest }">
    <template v-if="slots.default || action === 'repeat'" #default><slot v-bind="scope"><PlayerGlyph :name="glyph" :class="ui.icon" data-part="icon" /></slot></template>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </PlayerChoice>
  <PlayerOpens v-else-if="VIEWS.has(action) && way !== 'view'" :view="action as 'queue'" :side="way === 'side'" :scope="scope" :text="text" :labels="labels" :button="shell" :panel-class="ui.panel" :body-class="ui.body" :heading-class="ui.heading" v-bind="rest">
    <slot v-bind="scope"><PlayerGlyph :name="glyph" :class="ui.icon" data-part="icon" /></slot>
    <template v-if="slots.panel" #panel="inside"><slot name="panel" v-bind="inside" /></template>
  </PlayerOpens>
  <LpButton v-else v-bind="{ ...shell, ...rest }" :pressed="MODES.has(action) || (place && VIEWS.has(action)) ? active : undefined" @click="press">
    <slot v-bind="scope">
      <PlayGlyph v-if="action === 'play'" :playing="player.showsPause.value" :size="0" :class="ui.icon" data-part="icon" />
      <Transition v-else v-bind="ICON_SWAP">
        <PlayerGlyph :key="glyph" :name="glyph" :class="ui.icon" data-part="icon" :seconds="player.skipSeconds" />
      </Transition>
    </slot>
    <span v-if="MODES.has(action)" :class="[ui.dot, active ? '' : 'scale-0']" data-part="dot" aria-hidden="true" />
    <!-- While a track is on its way a ring turns round the play button, which keeps its place. -->
    <Transition v-if="action === 'play'" v-bind="FADE">
      <svg v-if="player.status.value === 'loading'" viewBox="0 0 48 48" :class="ui.ring" data-part="ring" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="24" cy="24" r="22.5" stroke-dasharray="36 200" />
      </svg>
    </Transition>
  </LpButton>
</template>
