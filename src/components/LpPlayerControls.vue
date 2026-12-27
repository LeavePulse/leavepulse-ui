<script lang="ts">
export default { inheritAttrs: false }

/** The transport's parts, for its `ui` prop, `lpConfig({ ui: { playerControls } })` and `[data-part]` CSS. */
export type PlayerControlsPart = "root"
</script>

<script setup lang="ts">
/*
 * A row of player buttons: shuffle, previous, play, next and repeat, or any
 * others in any order.
 *
 *   <LpPlayerControls />
 *   <LpPlayerControls :items="['back', 'play', 'forward', 'rate']" />
 *   <LpPlayerControls :items="['play', 'share']"><template #share>...</template></LpPlayerControls>
 *
 * For a button called X there are three depths to change it:
 *   variant `{ action: 'volume', variant: 'row' }` in place of its name
 *   inside  the slots `X-icon` (what is on it) and `X-panel` (what it opens)
 *   whole   the slot `X`: yours from top to bottom. A name the player does not
 *           know is your own button and has only this.
 * Every slot is given the same thing (`PlayerScope`): the player's state and
 * what can be done with it.
 */
import { computed } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpPlayerButton from "./LpPlayerButton.vue"
import { PLAYER_ACTIONS, usePartScope, type PlayerAction, type PlayerItem, type PlayerVariant, type PlayerSlot } from "./playerParts"
import { playerOf, type PlayerLabels } from "./playerProp"

const props = withDefaults(
  defineProps<{
    /** The player to drive; the app's own by default. */
    player?: AudioPlayer
    size?: "md" | "lg"
    /** The buttons, in order. */
    items?: readonly PlayerItem[]
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root. A button's own are LpPlayerButton's. */
    ui?: UiOverrides<PlayerControlsPart>
  }>(),
  { size: "md", items: () => ["shuffle", "previous", "play", "next", "repeat"] },
)
const slots = defineSlots<{
  /** A button by its name in `items`; with `-icon` or `-panel` after it, the inside of one. */
  [item: string]: PlayerSlot | undefined
}>()

const player = playerOf(props.player)
const scope = usePartScope(player)
const list = computed(() => props.items.map((item): { name: string; variant?: PlayerVariant } => (typeof item === "string" ? { name: item } : { name: item.action, variant: item.variant })))
const ui = useUi<PlayerControlsPart>(
  "playerControls",
  () => ({ root: props.size === "lg" ? "flex items-center justify-between gap-2 @max-xs:gap-0" : "flex items-center gap-1" }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div :class="rootClass" data-lp-player-controls data-part="root" v-bind="rest">
    <template v-for="{ name, variant } in list" :key="name">
      <slot :name="name" v-bind="scope">
        <LpPlayerButton v-if="PLAYER_ACTIONS.has(name)" :action="name as PlayerAction" :variant="variant" :player="player" :size="size" :labels="labels">
          <template v-if="slots[`${name}-icon`]" #default="inside"><slot :name="`${name}-icon`" v-bind="inside" /></template>
          <template v-if="slots[`${name}-panel`]" #panel="inside"><slot :name="`${name}-panel`" v-bind="inside" /></template>
        </LpPlayerButton>
      </slot>
    </template>
  </div>
</template>
