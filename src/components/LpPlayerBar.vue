<script lang="ts">
export default { inheritAttrs: false }

/** The player bar's parts, for its `ui` prop, `lpConfig({ ui: { playerBar } })` and `[data-part]` CSS. */
export type PlayerBarPart = "root" | "wide" | "track" | "cover" | "veil" | TitlePart | "tools" | "mini" | "progress" | "progressFill" | "scrim" | "sheet"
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
 *   top edge. A press on the cover, or anywhere on the mini player, opens the
 *   full view, which grows out of the bar; a finger pulls it up and down.
 * - The buttons are lists: `controls`, `tools` and `mini` name them in order,
 *   each with a `variant` if you like, and a name of your own is drawn by the
 *   slot of that name.
 * - Every part can be changed at three depths: a prop, a slot for its inside
 *   (`volume-panel`, `seek-rail`, `cover-art`, `title-lines`, `notice`), a slot
 *   for the whole of it (`volume`, `seek`, `cover`, `title`, `wide`, `mini`,
 *   `full`). Every slot is given the same `PlayerScope`.
 * - Keys, a right click and the wheel work by themselves; `keys`, `menus` and
 *   `wheel` change them, `hotkeys` lets the keys work from anywhere.
 * - The full view's code loads when the bar has something to play, and
 *   `full="none"` leaves opening to the app (`open`).
 * - It sticks to the bottom of what scrolls it; above a bottom navigation put
 *   it in LpAppShell's `#player` slot.
 */
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch, type Component } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import type { OverlayHistoryMode } from "../composables/useOverlayHistory"
import { useClipboard } from "../composables/useClipboard"
import { useFoot } from "../composables/foot"
import { usePlayerHotkeys, type PlayerKeyMap } from "../composables/usePlayerHotkeys"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu from "./LpContextMenu.vue"
import LpCoverArt from "./LpCoverArt.vue"
import LpPlayerControls from "./LpPlayerControls.vue"
import LpPlayerSeek from "./LpPlayerSeek.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import { currentItems, playerItems, titleOf, type MenuContext } from "./playerMenus"
import { playerScope, providePlace, usePlace, type TitlePart, useMenu, yieldMenu, type NowPlayingView, type PlayerItem, type PlayerMenus, type PlayerSlot, type PlayerWheel } from "./playerParts"
import type { PlayerMotion } from "./PlayerSheet.vue"
import PlayerLine from "./PlayerLine.vue"
import PlayerTitle from "./PlayerTitle.vue"
import { usePlayerUndo, type PlayerUndo } from "./playerUndo"
import { PLAYER_LABELS, playerOf, usePlayerNotice, type PlayerLabels } from "./playerProp"

const LpShortcutsDialog = defineAsyncComponent(() => import("./LpShortcutsDialog.vue"))

const props = withDefaults(
  defineProps<{
    player?: AudioPlayer
    /** The transport in a wide place, in order. */
    controls?: readonly PlayerItem[]
    /** The buttons at the end in a wide place. */
    tools?: readonly PlayerItem[]
    /** The buttons of the mini player. */
    mini?: readonly PlayerItem[]
    /** The full view: a sheet that grows out of the bar, or none (the app opens its own page on `open`). */
    full?: "sheet" | "none"
    /** Stays when nothing is chosen, with a line that says so. */
    showEmpty?: boolean
    /** `sticky` keeps it at the bottom of what scrolls; `static` leaves it where it is put. */
    position?: "sticky" | "static"
    /** The full view's top line: where the music plays from. */
    playingFrom?: string
    /** The keys work from anywhere in the app, not only while the focus is in the player. */
    hotkeys?: boolean
    /** Other keys, false to leave one out, and actions of your own (see `PLAYER_HOTKEYS`). */
    keys?: PlayerKeyMap
    /** The right-click menus of its parts: false for none, or a function that changes the items. */
    menus?: PlayerMenus
    /** What the wheel does over its parts: false for nothing, or your own. */
    wheel?: PlayerWheel
    /** What a removal from the queue offers: a toast with Undo and Ctrl+Z (default), nothing (false), or your own way to say it. */
    undo?: PlayerUndo
    /** The screen stays on while the words are open and the music plays (default true). */
    keepAwake?: boolean
    /** How the full view opens: a spring's feel, or false for at once. */
    motion?: PlayerMotion
    /** Back closes the full view (see `provideOverlayHistory`). */
    history?: OverlayHistoryMode
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, wide (the one row), track (cover, title and seek bar), cover, veil (over the cover under the pointer), title, artist, notice (what the player says in the artist's place), live (the mark of a stream), tools (the buttons at the end), mini (the narrow row), progress (the line on its top edge), progressFill (what of it has played), scrim and sheet (the full view's ground and panel). */
    ui?: UiOverrides<PlayerBarPart>
  }>(),
  {
    controls: () => ["shuffle", "previous", "play", "next", "repeat"],
    tools: () => ["volume", "lyrics", "queue"],
    mini: () => ["play", "next"],
    full: "sheet",
    showEmpty: false,
    position: "sticky",
    hotkeys: false,
    motion: true,
    history: undefined,
    keys: undefined,
    menus: undefined,
    wheel: undefined,
    undo: undefined,
    keepAwake: undefined,
  },
)
/** The full view is open. */
const expanded = defineModel<boolean>("expanded", { default: false })
const view = defineModel<NowPlayingView>("view", { default: "cover" })
const emit = defineEmits<{
  /** The person asked for the full view, with what they want in it. */
  (e: "open", view: NowPlayingView): void
}>()

const slots = defineSlots<{
  /** The whole wide bar, or the whole mini player. */
  wide?: PlayerSlot
  mini?: PlayerSlot
  /** In place of the full view, inside the sheet. Give its cover's parent `data-player-cover` and it flies there. */
  full?: PlayerSlot
  /** A wide bar, before the transport and after the tools. */
  start?: PlayerSlot
  end?: PlayerSlot
  /** The cover with its press; `cover-art` is the picture alone. */
  cover?: PlayerSlot
  /** The title and the artist; `title-lines` is their words alone. */
  title?: PlayerSlot
  /** What the player says about itself in the artist's place, and the mark of a stream. */
  notice?: PlayerSlot
  live?: PlayerSlot
  /** The wide bar's seek bar; `seek-rail` is what is drawn in it. */
  seek?: PlayerSlot
  /** After the title: a heart. Goes to the full view too; not shown in the mini player. */
  actions?: PlayerSlot
  /** A button by its name in `controls`, `tools` or `mini`; with `-icon` or `-panel` after it, the inside of one. */
  [item: string]: PlayerSlot | undefined
}>()
/** The bar's own; everything else goes on to the full view, and to the rows of buttons. */
const REGIONS = new Set(["wide", "mini", "full", "start", "end", "cover", "title", "seek", "default"])
const passed = computed(() => Object.keys(slots).filter((name) => !REGIONS.has(name)))

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const track = player.track
const shown = computed(() => props.showEmpty || !!track.value)

const root = ref<HTMLElement | null>(null)
/* The sheet and what is in it come together, so the first opening moves like every other. */
const sheet = shallowRef<{ Sheet: Component; Full: Component } | null>(null)
const sheetEl = ref<{ pull: Record<string, (event: never) => void> } | null>(null)
useFoot(() => root.value, () => props.position === "sticky")
let loading: Promise<void> | null = null
const preload = () =>
  (loading ??= Promise.all([import("./PlayerSheet.vue"), import("./LpNowPlaying.vue")]).then(
    ([a, b]) => void (sheet.value = { Sheet: a.default, Full: b.default }),
    // Offline: the next press asks again.
    () => void (loading = null),
  ))

/* What the sheet follows; `expanded` waits for its code. */
const sheetOpen = ref(false)
watch(
  expanded,
  async (now) => {
    if (now && props.full === "sheet") await preload().then(() => nextTick())
    sheetOpen.value = expanded.value
  },
  { immediate: true },
)
watch(sheetOpen, (now) => (expanded.value = now))

function open(to: NowPlayingView = "cover") {
  if (!track.value) return
  view.value = to
  emit("open", to)
  if (props.full === "sheet") expanded.value = true
}
const notice = usePlayerNotice(player, () => text.value)
const scope = playerScope(player, {
  get notice() {
    return notice.value
  },
  show: open,
  close: () => void (expanded.value = false),
})
const fullScope = playerScope(player, {
  get notice() {
    return notice.value
  },
  get view() {
    return view.value
  },
  show: (to) => void (view.value = to),
  close: scope.close,
})
const { copy } = useClipboard()
const taking = usePlayerUndo(player, () => text.value, () => props.undo)
const context = computed<MenuContext>(() => ({ player, taking, text: text.value, keys: keys.value, show: open, copy: (words) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed }) }))

const help = ref(false)
const helped = ref(false)
const keys = usePlayerHotkeys({
  player: props.player,
  enabled: () => shown.value && !!root.value && !expanded.value,
  scope: () => (props.hotkeys ? undefined : root.value),
  home: () => root.value,
  keys: () => props.keys,
  onView: (to) => open(to === "full" ? "cover" : to),
  onHelp: () => (help.value = helped.value = true),
  get onUndo() {
    return props.undo === false ? undefined : taking.undo
  },
  labels: () => props.labels,
})
const outer = usePlace()
providePlace({ view: computed(() => null), show: open, close: scope.close, keys, menus: computed(() => props.menus ?? {}), wheel: computed(() => props.wheel ?? {}), undo: computed(() => props.undo ?? outer?.undo?.value), keepAwake: computed(() => props.keepAwake ?? outer?.keepAwake?.value) })
const barMenu = useMenu("player", () => props.menus?.player, () => playerItems(context.value), scope, "menus")
const trackMenu = useMenu("track", () => props.menus?.track, () => currentItems(context.value), scope, "menus")

const down = (event: PointerEvent) => sheetEl.value?.pull.onPointerdown?.(event as never)

/* It comes and goes by its height, so the page above it slides instead of jumping. */
function slide(el: Element, show: boolean, done: () => void) {
  const node = el as HTMLElement
  if (props.motion === false || prefersReducedMotion()) return done()
  const full = node.scrollHeight
  const from = show ? 0 : node.offsetHeight
  node.style.overflow = "hidden"
  const run = node.animate([{ height: `${from}px`, opacity: show ? 0.4 : 1 }, { height: `${show ? full : 0}px`, opacity: show ? 1 : 0.4 }], {
    duration: durationToken("duration-slow", 420, node),
    easing: easingToken("ease-emphasized", "ease-out", node),
  })
  run.finished.then(
    () => {
      node.style.overflow = ""
      done()
    },
    () => {},
  )
}

const ui = useUi<PlayerBarPart>(
  "playerBar",
  () => ({
    root: [
      "@container/bar z-20 w-full bg-surface-raised text-ink shadow-[0_-1px_0_var(--color-line)]",
      props.position === "sticky" ? "sticky bottom-0 pr-(--lp-player-safe,var(--lp-safe-right)) pb-(--lp-player-safe,var(--lp-safe-bottom)) pl-(--lp-player-safe,var(--lp-safe-left))" : "relative",
    ].join(" "),
    wide: "hidden h-18 items-center gap-5 px-4 @3xl/bar:flex",
    track: "flex min-w-0 flex-1 items-center gap-3",
    cover: "size-11",
    veil: "absolute inset-0 grid place-items-center rounded-control bg-black/55 text-white opacity-0 transition-opacity duration-(--duration-fast) group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100 group-disabled/cover:hidden motion-reduce:transition-none",
    title: "",
    artist: "",
    notice: "",
    live: "",
    tools: "flex shrink-0 items-center justify-end gap-0.5",
    mini: "flex h-16 items-center gap-1 pe-2 @3xl/bar:hidden",
    progress: "absolute inset-x-0 top-0 h-0.5 bg-ink/15",
    progressFill: "h-full bg-brand",
    scrim: "",
    sheet: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <Transition :css="false" @enter="(el, done) => slide(el, true, done)" @leave="(el, done) => slide(el, false, done)">
    <section v-if="shown" ref="root" :class="rootClass" :aria-label="text.region" data-lp-player-bar data-part="root" @vue:mounted="full === 'sheet' && track && preload()" @contextmenu.capture="yieldMenu" @pointerenter="full === 'sheet' && preload()" v-bind="rest">
      <LpContextMenu :items="barMenu">
      <div class="relative">
      <!-- Wide: one row. -->
      <div :class="ui.wide" data-part="wide">
        <slot name="wide" v-bind="scope">
        <slot name="start" v-bind="scope" />
        <LpPlayerControls v-if="controls.length" :player="player" :items="controls" :labels="labels" class="shrink-0">
          <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
        </LpPlayerControls>
        <LpContextMenu :items="trackMenu" :title="track ? titleOf(track) : undefined">
        <div :class="ui.track" data-part="track">
          <slot name="cover" v-bind="scope">
            <button type="button" class="group/cover relative shrink-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring" :aria-label="text.open" :title="text.open" :disabled="!track" aria-haspopup="dialog" @click="open()">
              <span class="block" data-player-cover>
                <slot name="cover-art" v-bind="scope"><LpCoverArt :src="track?.cover" :seed="track?.album ?? track?.id" :class="ui.cover" data-part="cover" /></slot>
              </span>
              <span :class="ui.veil" data-part="veil"><PlayerGlyph name="expand" :size="20" /></span>
            </button>
          </slot>
          <div class="flex min-w-0 flex-1 flex-col">
            <slot name="title" v-bind="scope"><PlayerTitle :scope="scope" :text="text" :ui="ui" inline>
              <template v-if="slots['title-lines']" #lines="given"><slot name="title-lines" v-bind="given" /></template>
              <template v-if="slots.notice" #notice="given"><slot name="notice" v-bind="given" /></template>
              <template v-if="slots.live" #live="given"><slot name="live" v-bind="given" /></template>
            </PlayerTitle></slot>
            <slot name="seek" v-bind="scope"><LpPlayerSeek :player="player" :labels="labels">
              <template v-if="slots['seek-rail']" #rail="given"><slot name="seek-rail" v-bind="given" /></template>
              <template v-if="slots.live" #live="given"><slot name="live" v-bind="given" /></template>
            </LpPlayerSeek></slot>
          </div>
          <slot name="actions" v-bind="scope" />
        </div>
        </LpContextMenu>
        <LpPlayerControls v-if="tools.length" :class="ui.tools" :player="player" :items="tools" :labels="labels" data-part="tools">
          <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
        </LpPlayerControls>
        <slot name="end" v-bind="scope" />
        </slot>
      </div>

      <!-- Narrow: the mini player. The progress lies along the top edge, cut to the bar's own corners. -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] @3xl/bar:hidden" inert>
        <PlayerLine v-if="track && !player.live.value" :player="player" :class="ui.progress" :fill-class="ui.progressFill" data-part="progress" />
      </div>
      <div :class="ui.mini" data-part="mini" @pointerdown="full === 'sheet' && track && down($event)">
        <slot name="mini" v-bind="scope">
          <LpContextMenu :items="trackMenu" :title="track ? titleOf(track) : undefined">
          <div class="relative flex h-full min-w-0 flex-1 touch-none items-center gap-3 ps-3">
            <button type="button" class="absolute inset-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" :aria-label="text.open" :disabled="!track" aria-haspopup="dialog" @click="open()" />
            <span class="pointer-events-none block shrink-0" data-player-cover>
              <slot name="cover-art" v-bind="scope"><LpCoverArt :src="track?.cover" :seed="track?.album ?? track?.id" :class="ui.cover" data-part="cover" /></slot>
            </span>
            <div class="pointer-events-none min-w-0 flex-1 [&_button]:pointer-events-auto">
              <slot name="title" v-bind="scope"><PlayerTitle :scope="scope" :text="text" :ui="ui" live>
              <template v-if="slots['title-lines']" #lines="given"><slot name="title-lines" v-bind="given" /></template>
              <template v-if="slots.notice" #notice="given"><slot name="notice" v-bind="given" /></template>
              <template v-if="slots.live" #live="given"><slot name="live" v-bind="given" /></template>
            </PlayerTitle></slot>
            </div>
          </div>
          </LpContextMenu>
          <LpPlayerControls :player="player" :items="mini" :labels="labels">
            <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
          </LpPlayerControls>
        </slot>
      </div>
      </div>
      </LpContextMenu>
    </section>
  </Transition>
  <component :is="sheet.Sheet" v-if="sheet && full === 'sheet'" ref="sheetEl" v-model:open="sheetOpen" :title="text.nowPlaying" :origin="() => root" :motion="motion" :history="history" :class="ui.sheet" :scrim-class="ui.scrim">
    <slot name="full" v-bind="fullScope">
      <component :is="sheet.Full" v-model:view="view" :player="player" :playing-from="playingFrom" :labels="labels" hotkeys :keys="props.keys" :menus="menus" :wheel="wheel" closable @close="expanded = false">
        <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
      </component>
    </slot>
  </component>
  <LpShortcutsDialog v-if="helped" v-model:open="help" live :title="text.keys" />
</template>
