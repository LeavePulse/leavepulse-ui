<script lang="ts">
export default { inheritAttrs: false }

/** The player bar's parts, for its `ui` prop, `lpConfig({ ui: { playerBar } })` and `[data-part]` CSS. */
export type PlayerBarPart = "root" | "track" | "cover" | "tools"
</script>

<script setup lang="ts">
/*
 * The strip at the bottom of an app that plays music: what is on, where it
 * is, and the transport. One line in the app's layout is the whole player:
 *
 *   <LpPlayerBar />
 *
 * - Nothing chosen, nothing shown: it rises in with the first track.
 * - In a wide place it holds everything in one row, the seek bar right under
 *   the title it belongs to. In a narrow one (a phone, a small window) it is
 *   a mini player: cover, title, play and next, with the progress along its
 *   top edge; a press anywhere else, or a swipe up, opens the full view.
 * - The full view (LpNowPlaying in a full-screen LpDrawer) loads when it is
 *   first opened. `full="none"` leaves opening to the app (`open`).
 * - It sticks to the bottom of what scrolls it; above a bottom navigation put
 *   it in LpAppShell's `#player` slot.
 */
import { computed, defineAsyncComponent, ref } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import type { PlayerTrack } from "../composables/playerQueue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpCover from "./LpCover.vue"
import type { NowPlayingView } from "./LpNowPlaying.vue"
import LpPlayerControls from "./LpPlayerControls.vue"
import LpPlayerSeek from "./LpPlayerSeek.vue"
import LpPopover from "./LpPopover.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import PlayerTitle from "./PlayerTitle.vue"
import PlayGlyph from "./PlayGlyph.vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import VideoVolume from "./VideoVolume.vue"

const LpDrawer = defineAsyncComponent(() => import("./LpDrawer.vue"))
const LpNowPlaying = defineAsyncComponent(() => import("./LpNowPlaying.vue"))
const LpTrackList = defineAsyncComponent(() => import("./LpTrackList.vue"))

const props = withDefaults(
  defineProps<{
    player?: AudioPlayer
    /** The full view: a full-screen sheet, or none (the app opens its own page on `open`). */
    full?: "sheet" | "none"
    /** Stays when nothing is chosen, with a line that says so. */
    always?: boolean
    /** `sticky` keeps it at the bottom of what scrolls; `static` leaves it where it is put. */
    position?: "sticky" | "static"
    /** The full view's top line: where the music plays from. */
    source?: string
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, track (cover, title and seek bar), cover, tools (the buttons at the end). */
    ui?: UiOverrides<PlayerBarPart>
  }>(),
  { full: "sheet", always: false, position: "sticky" },
)
/** The full view is open. */
const expanded = defineModel<boolean>("expanded", { default: false })
const view = defineModel<NowPlayingView>("view", { default: "cover" })
const emit = defineEmits<{
  /** The person asked for the full view, with what they want in it. */
  (e: "open", view: NowPlayingView): void
}>()
defineSlots<{
  /** After the title: a heart. Not shown in the mini player. */
  actions?(props: { track: PlayerTrack | null }): unknown
  /** Before the volume: a device picker, a sleep timer. */
  tools?(props: { track: PlayerTrack | null }): unknown
}>()

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const track = player.track
const shown = computed(() => props.always || !!track.value)
/** The sheet has been asked for once: its code is here from now on, so it can also slide away. */
const met = ref(false)

function open(to: NowPlayingView = "cover") {
  if (!track.value) return
  view.value = to
  emit("open", to)
  if (props.full === "none") return
  met.value = true
  expanded.value = true
}

/* A swipe up on the mini player opens it, as a press does. */
let startY = 0
function onSwipeEnd(event: PointerEvent) {
  if (event.pointerType === "touch" && startY - event.clientY > 24) open()
}

const showsPause = computed(() => player.wantsPlay.value && player.status.value !== "blocked")
const ui = useUi<PlayerBarPart>(
  "playerBar",
  () => ({
    root: ["@container/bar z-20 w-full border-t border-line bg-surface-raised text-ink", props.position === "sticky" ? "sticky bottom-0" : "relative"].join(" "),
    track: "flex min-w-0 flex-1 items-center gap-3",
    cover: "size-11",
    tools: "flex items-center justify-end gap-0.5",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const TOOL = "size-9 rounded-pill pointer-coarse:size-11"
</script>

<template>
  <Transition
    enter-active-class="transition-[translate,opacity] duration-(--duration-slow) ease-(--ease-emphasized) motion-reduce:transition-none"
    leave-active-class="transition-[translate,opacity] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
    enter-from-class="translate-y-full opacity-0"
    leave-to-class="translate-y-full opacity-0"
  >
    <section v-if="shown" :class="rootClass" v-bind="rest" :aria-label="text.region" data-lp-player-bar data-part="root">
      <!-- Wide: one row. -->
      <div class="hidden h-18 items-center gap-5 px-4 @3xl/bar:flex">
        <LpPlayerControls :player="player" :labels="labels" class="shrink-0" />
        <div :class="ui.track" data-part="track">
          <button type="button" class="group/cover relative shrink-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring" :aria-label="text.open" :title="text.open" :disabled="!track" aria-haspopup="dialog" @click="open()">
            <LpCover :src="track?.cover" :seed="track?.album ?? track?.id" :class="ui.cover" data-part="cover" />
            <span class="absolute inset-0 grid place-items-center rounded-control bg-black/55 text-white opacity-0 transition-opacity duration-(--duration-fast) group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 group-disabled/cover:hidden motion-reduce:transition-none"><PlayerGlyph name="expand" :size="20" /></span>
          </button>
          <div class="flex min-w-0 flex-1 flex-col">
            <PlayerTitle :player="player" :text="text" inline />
            <LpPlayerSeek :player="player" :labels="labels" />
          </div>
          <slot name="actions" :track="track" />
        </div>
        <div :class="ui.tools" data-part="tools">
          <slot name="tools" :track="track" />
          <VideoVolume :media="player" :labels="text" class="[&_button]:text-muted [&_button]:hover:text-ink" />
          <LpButton variant="muted" square :class="TOOL" :disabled="!track" :aria-label="text.lyrics" :title="text.lyrics" @click="open('lyrics')"><PlayerGlyph name="lyrics" :size="18" /></LpButton>
          <LpPopover side="top" align="end" :side-offset="16" :aria-label="text.queue" panel-class="w-[26rem] max-h-[60vh] p-2">
            <template #trigger>
              <LpButton variant="muted" square :class="TOOL" :aria-label="text.queue" :title="text.queue"><PlayerGlyph name="queue" :size="18" /></LpButton>
            </template>
            <h2 class="px-3 pt-1.5 pb-2 text-sm font-semibold">{{ text.queue }}</h2>
            <LpTrackList queue :player="player" :labels="labels" />
          </LpPopover>
        </div>
      </div>

      <!-- Narrow: the mini player. The progress lies on the top border, cut to the bar's own corners. -->
      <div class="pointer-events-none absolute inset-x-0 -top-px bottom-0 overflow-hidden rounded-[inherit] @3xl/bar:hidden" inert>
        <LpPlayerSeek v-if="!player.live.value" :player="player" times="none" class="absolute inset-x-0 top-0" :ui="{ bar: 'h-0.5! items-start', rail: 'h-0.5! rounded-none', progress: 'rounded-none', thumb: 'hidden', buffered: 'hidden' }" />
      </div>
      <div class="flex h-16 items-center gap-1 pe-2 @3xl/bar:hidden" @pointerdown="startY = $event.clientY" @pointerup="onSwipeEnd">
        <div class="relative flex h-full min-w-0 flex-1 touch-none items-center gap-3 ps-3">
          <button type="button" class="absolute inset-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" :aria-label="text.open" :disabled="!track" aria-haspopup="dialog" @click="open()" />
          <LpCover :src="track?.cover" :seed="track?.album ?? track?.id" :class="[ui.cover, 'pointer-events-none']" data-part="cover" />
          <PlayerTitle class="pointer-events-none flex-1 [&_button]:pointer-events-auto" :player="player" :text="text" live />
        </div>
        <LpButton variant="ghost" square class="size-11 rounded-pill" :disabled="!track" :aria-label="showsPause ? text.pause : text.play" :loading="player.status.value === 'loading'" @click="player.toggle()"><PlayGlyph :playing="showsPause" :size="19" /></LpButton>
        <LpButton variant="ghost" square class="size-11 rounded-pill" :disabled="!player.hasNext.value" :aria-label="text.next" @click="player.next()"><PlayerGlyph name="next" :size="22" /></LpButton>
      </div>
    </section>
  </Transition>
  <LpDrawer v-if="met" v-model:open="expanded" direction="bottom" size="full" fill :handle="false" :aria-label="text.nowPlaying" :ui="{ body: 'p-0' }">
    <LpNowPlaying v-model:view="view" :player="player" :source="source" :labels="labels" closable @close="expanded = false">
      <template v-if="$slots.actions" #actions="bound"><slot name="actions" v-bind="bound" /></template>
      <template v-if="$slots.tools" #tools="bound"><slot name="tools" v-bind="bound" /></template>
    </LpNowPlaying>
  </LpDrawer>
</template>
