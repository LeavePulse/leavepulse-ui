<script lang="ts">
export default { inheritAttrs: false }

/** The transport's parts, for its `ui` prop, `lpConfig({ ui: { playerControls } })` and `[data-part]` CSS. */
export type PlayerControlsPart = "root" | "button" | "play"
</script>

<script setup lang="ts">
/*
 * The transport: shuffle, previous, play, next, repeat.
 *
 *   <LpPlayerControls />
 *   <LpPlayerControls size="lg" />       a full view
 *   <LpPlayerControls :modes="false" />  just the three
 *
 * Play is the one filled button; what is on (shuffle, repeat) is told by the
 * brand colour and a dot under it, so it reads without colour too. While a
 * track is loading the play button keeps its place and a ring turns round it.
 */
import { computed } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import PlayGlyph from "./PlayGlyph.vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import { FADE, ICON_SWAP } from "./videoMotion"

const props = withDefaults(
  defineProps<{
    /** The player to drive; the app's own by default. */
    player?: AudioPlayer
    size?: "md" | "lg"
    /** Shuffle and repeat at the ends. */
    modes?: boolean
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, button (every one but play), play. */
    ui?: UiOverrides<PlayerControlsPart>
  }>(),
  { size: "md", modes: true },
)

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const large = computed(() => props.size === "lg")
const none = computed(() => !player.entries.value.length)

const showsPause = computed(() => player.wantsPlay.value && player.status.value !== "blocked")
const repeatName = computed(() => ({ off: text.value.repeat, all: text.value.repeatAll, one: text.value.repeatOne })[player.repeat.value])
const cycleRepeat = () => player.setRepeat(({ off: "all", all: "one", one: "off" } as const)[player.repeat.value])

const ui = useUi<PlayerControlsPart>(
  "playerControls",
  () => ({
    root: large.value ? "flex items-center justify-between gap-2" : "flex items-center gap-1",
    button: large.value ? "size-12 rounded-pill" : "size-9 rounded-pill pointer-coarse:size-11",
    play: large.value ? "size-16 rounded-pill" : "size-10 rounded-pill pointer-coarse:size-11",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const icon = computed(() => (large.value ? 28 : 19))
const mode = computed(() => (large.value ? 21 : 17))
const DOT = "pointer-events-none absolute bottom-1 start-1/2 size-1 -translate-x-1/2 rounded-full bg-brand transition-[scale] duration-(--duration-fast) rtl:translate-x-1/2 motion-reduce:transition-none"
</script>

<template>
  <div :class="rootClass" v-bind="rest" data-lp-player-controls data-part="root">
    <LpButton v-if="modes" variant="muted" square :class="[ui.button, 'relative', player.shuffle.value ? 'text-brand hover:text-brand' : '']" :disabled="none" :aria-label="text.shuffle" :title="text.shuffle" :aria-pressed="player.shuffle.value" data-part="button" @click="player.setShuffle(!player.shuffle.value)">
      <PlayerGlyph name="shuffle" :size="mode" /><span :class="[DOT, player.shuffle.value ? '' : 'scale-0']" aria-hidden="true" />
    </LpButton>
    <LpButton variant="ghost" square :class="ui.button" :disabled="!player.hasPrevious.value" :aria-label="text.previous" :title="text.previous" data-part="button" @click="player.previous()">
      <PlayerGlyph name="previous" :size="icon" />
    </LpButton>
    <span class="relative inline-flex">
      <LpButton square :class="ui.play" :disabled="none" :aria-label="showsPause ? text.pause : text.play" :title="showsPause ? text.pause : text.play" data-part="play" @click="player.toggle()">
        <PlayGlyph :playing="showsPause" :size="large ? 26 : 17" />
      </LpButton>
      <Transition v-bind="FADE">
        <svg v-if="player.status.value === 'loading'" viewBox="0 0 48 48" class="pointer-events-none absolute -inset-1 size-[calc(100%+0.5rem)] animate-spin text-brand motion-reduce:animate-none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="24" cy="24" r="22.5" stroke-dasharray="36 200" />
        </svg>
      </Transition>
    </span>
    <LpButton variant="ghost" square :class="ui.button" :disabled="!player.hasNext.value" :aria-label="text.next" :title="text.next" data-part="button" @click="player.next()">
      <PlayerGlyph name="next" :size="icon" />
    </LpButton>
    <LpButton v-if="modes" variant="muted" square :class="[ui.button, 'relative', player.repeat.value !== 'off' ? 'text-brand hover:text-brand' : '']" :disabled="none" :aria-label="repeatName" :title="repeatName" :aria-pressed="player.repeat.value !== 'off'" data-part="button" @click="cycleRepeat">
      <Transition v-bind="ICON_SWAP">
        <PlayerGlyph :key="player.repeat.value === 'one' ? 'one' : 'all'" :name="player.repeat.value === 'one' ? 'repeatOne' : 'repeat'" :size="mode" />
      </Transition>
      <span :class="[DOT, player.repeat.value !== 'off' ? '' : 'scale-0']" aria-hidden="true" />
    </LpButton>
  </div>
</template>
