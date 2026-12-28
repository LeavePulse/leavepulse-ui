<script lang="ts">
export default { inheritAttrs: false }

/** The volume's parts, for its `ui` prop, `lpConfig({ ui: { playerVolume } })` and `[data-part]` CSS. */
export type PlayerVolumePart = "root" | "button" | "icon" | "panel" | "value" | "slider"
</script>

<script setup lang="ts">
/*
 * The volume of a music player.
 *
 *   <LpPlayerVolume />                    a slider over the button; nothing beside it moves
 *   <LpPlayerVolume variant="row" />         always open in the row
 *   <LpPlayerVolume variant="slide" />       opens in the row
 *   <LpPlayerVolume variant="button" />      mute alone
 *   <LpPlayerVolume><template #panel="{ volume, setVolume }">...</template></LpPlayerVolume>
 *
 * - A press mutes; a finger's first tap opens the slider, with mute inside.
 * - The wheel turns it 5% a notch, 1% with Shift; the arrows do on the button.
 * - A right click offers 100, 75, 50, 25 and mute.
 * - The `panel` slot is what pops up, with the opening, the way to it, the
 *   focus and the closing kept. For a volume of your own from top to bottom
 *   use the `volume` slot of the bar or the row it stands in, or
 *   `useAudioPlayer()`.
 */
import { computed, ref, useSlots } from "vue"
import type { PlayerSound } from "../composables/useAudioPlayer"
import { useClipboard } from "../composables/useClipboard"
import { useAppleKeyboard } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { firstCombo, PLAYER_HOTKEYS } from "../composables/usePlayerHotkeys"
import { usePlayerWheel, volumeSteps } from "../composables/usePlayerWheel"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu from "./LpContextMenu.vue"
import { volumeItems } from "./playerMenus"
import { tipOf, useMenu, usePartScope, usePlace, type PlayerMenu, type PlayerSlot, type PlayerWheelAct } from "./playerParts"
import { PLAYER_LABELS, soundOf, type PlayerLabels } from "./playerProp"
import VideoVolume from "./VideoVolume.vue"

const props = withDefaults(
  defineProps<{
    /** What it turns up and down: a player, the app's own by default, or anything with a volume and mute. */
    player?: PlayerSound
    variant?: "popover" | "row" | "slide" | "button"
    size?: "md" | "lg"
    /** The right-click menu: false for none, or a function that changes its items. */
    menu?: PlayerMenu
    /** The wheel: false leaves it to the page, a function takes the steps turned. */
    wheel?: PlayerWheelAct
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, button, icon (the speaker), panel (the popup), value (the per cent in it), slider. */
    ui?: UiOverrides<PlayerVolumePart>
  }>(),
  { variant: "popover", size: "md", menu: undefined, wheel: undefined },
)
defineSlots<{
  /** In place of the speaker on the button. */
  icon?: PlayerSlot
  /** In place of the slider that pops up. */
  panel?: PlayerSlot
}>()
const slots = useSlots()

const player = soundOf(props.player)
const place = usePlace()
const apple = useAppleKeyboard()
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const volume = ref<{ close: () => void } | null>(null)
const scope = usePartScope(player, { close: () => volume.value?.close() })
const { copy } = useClipboard()
const keys = computed(() => place?.keys.value ?? PLAYER_HOTKEYS)
const items = useMenu("volume", () => props.menu, () => volumeItems({ player, text: text.value, keys: keys.value, copy }), scope)
const wheel = usePlayerWheel("volume", scope, volumeSteps(player), () => props.wheel)

const ui = useUi<PlayerVolumePart>(
  "playerVolume",
  () => ({
    root: "shrink-0",
    button: `rounded-pill text-muted hover:text-ink ${props.size === "lg" ? "size-[min(3rem,max(44px,15cqw))]" : "size-9 any-pointer-coarse:size-11"}`,
    // Larger on a larger button, smaller on a smaller one.
    icon: props.size === "lg" ? "size-[min(max(20px,41%),68%)]" : "size-[min(max(17px,38%),68%)]",
    panel: "",
    value: "",
    slider: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <LpContextMenu :items="items" :title="text.volume">
    <VideoVolume ref="volume" :class="rootClass" :media="player" :labels="text" :variant="variant" :ui="ui" :wheel="wheel" :tip="(name) => tipOf(name, firstCombo(keys.mute), apple)" data-lp-player-volume data-part="root" data-action="volume" v-bind="rest">
      <template v-if="slots.icon" #icon><slot name="icon" v-bind="scope" /></template>
      <template v-if="slots.panel" #panel><slot name="panel" v-bind="scope" /></template>
    </VideoVolume>
  </LpContextMenu>
</template>
