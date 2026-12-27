<script lang="ts">
export default { inheritAttrs: false }

/** The full view's parts, for its `ui` prop, `lpConfig({ ui: { nowPlaying } })` and `[data-part]` CSS. */
export type NowPlayingPart = "root" | "top" | "head" | "cover" | "title" | "pane" | "deck" | "tools"

/** What stands beside the controls: only the cover, the queue, or the lyrics. */
export type NowPlayingView = "cover" | "queue" | "lyrics"
</script>

<script setup lang="ts">
/*
 * The whole player: artwork, what is playing, the transport, and beside it
 * the queue or the lyrics.
 *
 *   <LpNowPlaying />            fills the box it is in; LpPlayerBar opens it
 *   <LpNowPlaying view="lyrics" />
 *
 * - On a wide box the queue or the lyrics stand to the side and the cover
 *   keeps its place. On a phone they take the cover's room, and the cover
 *   glides into the corner beside the title, so what is playing and the
 *   transport never leave the screen or move under the thumb.
 * - It looks at its own box, not the window: the same component is a phone
 *   screen, a page and a side panel.
 */
import { computed, nextTick, ref, watch } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import type { PlayerTrack } from "../composables/playerQueue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpCover from "./LpCover.vue"
import LpIcon from "./LpIcon.vue"
import LpLyrics from "./LpLyrics.vue"
import LpPlayerControls from "./LpPlayerControls.vue"
import LpPlayerSeek from "./LpPlayerSeek.vue"
import LpScrollArea from "./LpScrollArea.vue"
import LpTrackList from "./LpTrackList.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import PlayerTitle from "./PlayerTitle.vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import VideoVolume from "./VideoVolume.vue"
import { FADE } from "./videoMotion"

const props = withDefaults(
  defineProps<{
    player?: AudioPlayer
    /** Shows the close button at the top (`close`). */
    closable?: boolean
    /** The line at the top: where the music plays from. "Now playing" by default. */
    source?: string
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, top (the line at the top), head (cover and title), cover, title, pane (queue or lyrics), deck (seek bar and controls), tools (the row under them). */
    ui?: UiOverrides<NowPlayingPart>
  }>(),
  { closable: false },
)
const view = defineModel<NowPlayingView>("view", { default: "cover" })
const emit = defineEmits<{ (e: "close"): void }>()
defineSlots<{
  /** Beside the title: a heart, a menu. */
  actions?(props: { track: PlayerTrack | null }): unknown
  /** In the row under the controls, between the volume and the lyrics. */
  tools?(props: { track: PlayerTrack | null }): unknown
}>()

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const open = computed(() => view.value !== "cover")
const toggle = (to: NowPlayingView) => (view.value = view.value === to ? "cover" : to)

/* The cover and the title travel to their new places on transforms (FLIP); the layout itself changes at once. */
const stage = ref<HTMLElement | null>(null)
const heading = ref<HTMLElement | null>(null)
watch(
  open,
  () => {
    const moved = [stage.value?.firstElementChild, heading.value].filter((el) => !!el) as HTMLElement[]
    const before = moved.map((el) => el.getBoundingClientRect())
    void nextTick(() => {
      moved.forEach((el, i) => {
        const from = before[i]!
        const to = el.getBoundingClientRect()
        if (prefersReducedMotion() || !to.width) return
        const scale = i === 0 ? from.width / to.width : 1
        el.style.transformOrigin = "0 0"
        el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})` }, { transform: "none" }], {
          duration: durationToken("duration-slow", 420, el),
          easing: easingToken("ease-emphasized", "ease-out", el),
        })
      })
    })
  },
  { flush: "pre" },
)

const ui = useUi<NowPlayingPart>(
  "nowPlaying",
  () => ({
    root: [
      "@container/now flex h-full min-h-0 w-full flex-col bg-surface text-ink",
    ].join(" "),
    top: "flex h-14 shrink-0 items-center gap-2 px-3",
    head: open.value ? "flex min-h-0 min-w-0 items-center gap-3 @4xl/now:flex-col @4xl/now:items-stretch @4xl/now:gap-6" : "flex min-h-0 min-w-0 flex-col items-stretch gap-5 @4xl/now:gap-6",
    cover: "rounded-card shadow-panel",
    title: "flex min-w-0 items-center gap-3",
    // Rows and lines pad themselves; on a phone that padding goes into the margin, so their text lines up with the title.
    pane: "flex min-h-0 min-w-0 flex-col @max-4xl/now:-mx-3",
    deck: "flex min-w-0 flex-col gap-2",
    tools: "flex items-center gap-1",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const TOGGLE = "size-11 rounded-pill"
</script>

<template>
  <section :class="rootClass" v-bind="rest" :aria-label="text.nowPlaying" data-lp-now-playing data-part="root">
    <div :class="ui.top" data-part="top">
      <LpButton v-if="closable" variant="ghost" square class="size-11 rounded-pill" :aria-label="text.close" :title="text.close" @click="emit('close')"><LpIcon name="lucide:chevron-down" :size="22" /></LpButton>
      <span class="min-w-0 flex-1 truncate text-center text-sm font-medium text-muted">{{ source ?? text.nowPlaying }}</span>
      <span v-if="closable" class="w-11" aria-hidden="true" />
    </div>
    <!-- On a wide box the column is as wide as the cover the height leaves room for, and the grid as tall as that column: the cover, the seek bar and the buttons share both edges, and the queue starts level with the cover. -->
    <div class="@container-size/stage flex min-h-0 flex-1 flex-col [--lp-now-column:clamp(18rem,100cqh_-_20.375rem,26rem)]">
    <div
      class="m-auto grid min-h-0 w-full flex-1 gap-x-14 gap-y-4 px-5 pb-5 @4xl/now:max-h-[calc(var(--lp-now-column)_+_20.375rem)] @4xl/now:gap-y-6 @4xl/now:px-10 @4xl/now:pt-6 @4xl/now:pb-10"
      :class="
        open
          ? 'max-w-6xl grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] @4xl/now:grid-cols-[var(--lp-now-column)_minmax(0,1fr)] @4xl/now:grid-rows-[minmax(0,1fr)_auto]'
          : 'max-w-[30rem] @4xl/now:max-w-[calc(var(--lp-now-column)_+_5rem)] grid-cols-1 grid-rows-[minmax(0,1fr)_auto]'
      "
    >
      <div :class="ui.head" data-part="head">
        <div ref="stage" class="@container-size grid place-items-center" :class="open ? 'size-14 shrink-0 @4xl/now:size-auto @4xl/now:min-h-0 @4xl/now:flex-1' : 'min-h-0 flex-1'">
          <LpCover :src="player.track.value?.cover" :seed="player.track.value?.album ?? player.track.value?.id" :class="[ui.cover, 'w-[min(100cqw,100cqh)]', open ? '@max-4xl/now:rounded-control @max-4xl/now:shadow-none' : '']" data-part="cover" />
        </div>
        <div ref="heading" :class="[ui.title, open ? 'flex-1 @4xl/now:flex-none' : '']" data-part="title">
          <PlayerTitle class="flex-1" :player="player" :text="text" large />
          <slot name="actions" :track="player.track.value" />
        </div>
      </div>

      <div v-if="open" :class="[ui.pane, '@4xl/now:col-start-2 @4xl/now:row-span-2 @4xl/now:row-start-1']" data-part="pane">
        <Transition v-bind="FADE" mode="out-in" appear>
          <LpLyrics v-if="view === 'lyrics'" :player="player" size="lg" class="flex-1" :labels="labels" />
          <div v-else class="flex min-h-0 flex-1 flex-col gap-2">
            <h2 class="px-3 text-sm font-semibold text-ink">{{ text.queue }}</h2>
            <LpScrollArea class="min-h-0 flex-1"><LpTrackList queue :player="player" :labels="labels" /></LpScrollArea>
          </div>
        </Transition>
      </div>

      <div :class="[ui.deck, open ? '@4xl/now:col-start-1 @4xl/now:row-start-2' : '']" data-part="deck">
        <LpPlayerSeek :player="player" times="below" :labels="labels" />
        <LpPlayerControls :player="player" size="lg" :labels="labels" />
        <div :class="ui.tools" data-part="tools">
          <VideoVolume :media="player" :labels="text" class="[&_button]:text-muted [&_button]:hover:text-ink pointer-coarse:hidden" />
          <span class="flex-1" />
          <slot name="tools" :track="player.track.value" />
          <LpButton variant="muted" square :class="[TOGGLE, view === 'lyrics' ? 'bg-brand-soft text-brand hover:text-brand' : '']" :aria-pressed="view === 'lyrics'" :aria-label="text.lyrics" :title="text.lyrics" @click="toggle('lyrics')"><PlayerGlyph name="lyrics" :size="20" /></LpButton>
          <LpButton variant="muted" square :class="[TOGGLE, view === 'queue' ? 'bg-brand-soft text-brand hover:text-brand' : '']" :aria-pressed="view === 'queue'" :aria-label="text.queue" :title="text.queue" @click="toggle('queue')"><PlayerGlyph name="queue" :size="20" /></LpButton>
        </div>
      </div>
    </div>
    </div>
  </section>
</template>
