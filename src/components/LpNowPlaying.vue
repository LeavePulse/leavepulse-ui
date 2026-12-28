<script lang="ts">
export default { inheritAttrs: false, appDefaults: true }

/** The full view's parts, for its `ui` prop, `lpConfig({ ui: { nowPlaying } })` and `[data-part]` CSS. */
export type NowPlayingPart = "root" | "top" | "playingFrom" | "close" | "body" | "cover" | "header" | TitlePart | "pane" | "heading" | "deck" | "tools"
</script>

<script setup lang="ts">
/*
 * The whole player: artwork, what is playing, the transport, and beside it
 * the queue, the lyrics or the chapters.
 *
 *   <LpNowPlaying />            fills the box it is in; LpPlayerBar opens it
 *   <LpNowPlaying view="lyrics" />
 *   <LpNowPlaying :controls="['back', 'play', 'forward']" :tools="['rate', 'chapters']" />
 *
 * - On a wide box the queue or the lyrics stand to the side and the cover
 *   keeps its place. On a phone they take the cover's room, and the cover
 *   glides into the corner beside the title, so what is playing and the
 *   transport never leave the screen or move under the thumb.
 * - A low box (a phone on its side, a small window) puts the cover beside the
 *   controls, so nothing has to scroll.
 * - It looks at its own box, not the window: the same component is a phone
 *   screen, a page and a side panel.
 * - The buttons are lists, and every part changes at three depths, as in
 *   LpPlayerBar: a prop, a slot for its inside (`queue-panel`, `seek-rail`,
 *   `cover-art`, `title-lines`, `notice`), a slot for the whole of it
 *   (`top`, `cover`, `title`, `seek`, `pane`, a button's name). The default
 *   slot is the whole layout. Every slot is given the same `PlayerScope`.
 */
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useClipboard } from "../composables/useClipboard"
import { useFoot } from "../composables/foot"
import { nodeWindow } from "../composables/realm"
import { usePlayerHotkeys, type PlayerKeyMap } from "../composables/usePlayerHotkeys"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpCoverArt from "./LpCoverArt.vue"
import LpIcon from "./LpIcon.vue"
import LpPlayerControls from "./LpPlayerControls.vue"
import LpPlayerSeek from "./LpPlayerSeek.vue"
import { usePlayerWheel, volumeSteps } from "../composables/usePlayerWheel"
import { currentItems, playerItems, titleOf, type MenuContext } from "./playerMenus"
import PlayerPane from "./PlayerPane.vue"
import { playerScope, providePlace, usePlace, useMenu, yieldMenu, type NowPlayingView, type PlayerItem, type PlayerMenus, type PlayerSlot, type PlayerWheel, type TitlePart } from "./playerParts"
import PlayerTitle from "./PlayerTitle.vue"
import { usePlayerUndo, type PlayerUndo } from "./playerUndo"
import { PLAYER_LABELS, playerOf, usePlayerNotice, type PlayerLabels } from "./playerProp"
import { FADE } from "./videoMotion"

const PlayerBackdrop = defineAsyncComponent(() => import("./PlayerBackdrop.vue"))
const LpShortcutsDialog = defineAsyncComponent(() => import("./LpShortcutsDialog.vue"))

const props = withDefaults(
  defineProps<{
    player?: AudioPlayer
    /** The transport, in order. */
    controls?: readonly PlayerItem[]
    /** The row of buttons under it. */
    tools?: readonly PlayerItem[]
    /** Shows the close button at the top (`close`). */
    closable?: boolean
    /** The line at the top: where the music plays from. "Now playing" by default. */
    playingFrom?: string
    /** The cover's colours drifting slowly behind it all; still while the music is, and with reduced motion. */
    backdrop?: boolean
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
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, top (the line at the top), playingFrom (its words), close (its button), body (the grid under it), cover, header (the title and the actions), title, artist, notice (what the player says in the artist's place), live (the mark of a stream), pane (queue, lyrics, chapters), heading (over the queue and the chapters), deck (seek bar and buttons), tools (the row under the transport). */
    ui?: UiOverrides<NowPlayingPart>
  }>(),
  {
    controls: () => ["shuffle", "previous", "play", "next", "repeat"],
    tools: () => ["volume", "lyrics", "queue"],
    closable: false,
    hotkeys: false,
    keys: undefined,
    menus: undefined,
    wheel: undefined,
    undo: undefined,
    keepAwake: undefined,
  },
)
const view = defineModel<NowPlayingView>("view", { default: "cover" })
const emit = defineEmits<{ (e: "close"): void }>()
const slots = defineSlots<{
  /** The whole layout: yours, with the keys, the menus and the parts inside still connected. */
  default?: PlayerSlot
  /** Behind everything: a colour, a picture. */
  background?: PlayerSlot
  /** In place of the line at the top. */
  top?: PlayerSlot
  /** The cover's place; `cover-art` is the picture alone. */
  cover?: PlayerSlot
  title?: PlayerSlot
  notice?: PlayerSlot
  live?: PlayerSlot
  /** Beside the title: a heart, a menu. */
  actions?: PlayerSlot
  seek?: PlayerSlot
  /** What stands beside the cover, for a view of your own or in place of a built-in one; `queue-panel`, `lyrics-panel` and `chapters-panel` change one of them. */
  pane?: PlayerSlot
  /** A button by its name in `controls` or `tools`; with `-icon` or `-panel` after it, the inside of one. */
  [item: string]: PlayerSlot | undefined
}>()
const REGIONS = new Set(["default", "background", "top", "cover", "title", "notice", "live", "actions", "seek", "pane"])
const passed = computed(() => Object.keys(slots).filter((name) => !REGIONS.has(name)))

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const track = player.track
const open = computed(() => view.value !== "cover")
/** Opens a view, or goes back to the cover when it is the one open. */
const show = (to: NowPlayingView) => void (view.value = view.value === to ? "cover" : to)
const notice = usePlayerNotice(player, () => text.value)
const scope = playerScope(player, {
  get notice() {
    return notice.value
  },
  get view() {
    return view.value
  },
  show,
  close: () => emit("close"),
})
const { copy } = useClipboard()
const taking = usePlayerUndo(player, () => text.value, () => props.undo)
const context = computed<MenuContext>(() => ({ player, taking, text: text.value, keys: keys.value, show, copy: (words) => void copy(words, { toast: text.value.copied, errorToast: text.value.copyFailed }) }))

const rootEl = ref<HTMLElement | null>(null)
/* Its buttons keep clear of toasts when it is the screen: its foot is the window's, or the shell's over a navigation. */
const deckEl = ref<HTMLElement | null>(null)
useFoot(
  () => deckEl.value,
  (deck) => {
    const shell = parseFloat(nodeWindow(deck).getComputedStyle(deck).getPropertyValue("--lp-shell-bottom")) || 0
    return Math.abs(rootEl.value!.getBoundingClientRect().bottom - (nodeWindow(deck).innerHeight - shell)) <= 2
  },
)
const help = ref(false)
const helped = ref(false)
const keys = usePlayerHotkeys({
  player: props.player,
  enabled: () => !!rootEl.value,
  scope: () => (props.hotkeys ? undefined : rootEl.value),
  // In a dialog the focus may rest on the dialog itself.
  home: () => rootEl.value?.closest<HTMLElement>("[role=dialog]") ?? rootEl.value,
  keys: () => props.keys,
  onView: (to) => (to !== "full" ? show(to) : props.closable ? emit("close") : void (view.value = "cover")),
  onHelp: () => (help.value = helped.value = true),
  get onUndo() {
    return props.undo === false ? undefined : taking.undo
  },
  labels: () => props.labels,
})
const outer = usePlace()
providePlace({ view, show, close: scope.close, keys, menus: computed(() => props.menus ?? {}), wheel: computed(() => props.wheel ?? {}), undo: computed(() => props.undo ?? outer?.undo?.value), keepAwake: computed(() => props.keepAwake ?? outer?.keepAwake?.value) })
const mainMenu = useMenu("player", () => props.menus?.player, () => playerItems(context.value), scope, "menus")
const trackMenu = useMenu("track", () => props.menus?.track, () => currentItems(context.value), scope, "menus")
const onCoverWheel = usePlayerWheel("cover", scope, volumeSteps(player), () => props.wheel?.cover, false)

/*
 * The layout changes at once and everything that stays (cover, title, deck)
 * travels to its new place on transforms. It starts from where each is seen,
 * so a second press on the way turns them round without a jump.
 */
const body = ref<HTMLElement | null>(null)
/** The pane on its way out stays where it was and gives its room back at once: the rest lands in one go, not again when it is gone. */
function pin(pane: HTMLElement, box: DOMRect) {
  const home = body.value!.getBoundingClientRect()
  Object.assign(pane.style, { position: "absolute", gridArea: "auto", left: `${box.left - home.left}px`, top: `${box.top - home.top}px`, width: `${box.width}px`, height: `${box.height}px` })
}
watch(
  open,
  (opens) => {
    const leaving = opens ? null : body.value?.querySelector<HTMLElement>(":scope > [data-part=pane]")
    const left = leaving?.getBoundingClientRect()
    const moved = [...(body.value?.querySelectorAll<HTMLElement>(":scope > [data-moves]") ?? [])].map((el) => (el.dataset.moves === "scale" ? (el.firstElementChild as HTMLElement) : el))
    const before = moved.map((el) => el.getBoundingClientRect())
    void nextTick(() => {
      if (leaving?.isConnected) pin(leaving, left!)
      if (prefersReducedMotion()) return
      for (const el of moved) for (const one of el.getAnimations()) one.cancel()
      const after = moved.map((el) => el.getBoundingClientRect())
      moved.forEach((el, i) => {
        const from = before[i]!
        const to = after[i]!
        const scale = el.parentElement?.dataset.moves === "scale" && to.width ? from.width / to.width : 1
        if (!to.width || (Math.abs(from.left - to.left) < 1 && Math.abs(from.top - to.top) < 1 && scale === 1)) return
        el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], {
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
    // The sheet says what of the screen is cut away; in a page it is the page's to keep clear of.
    // Over moving colours the quiet text is a stronger one.
    root: "relative isolate flex h-full min-h-0 w-full flex-col bg-surface pt-(--lp-now-safe-top,0px) pr-(--lp-now-safe-right,0px) pb-(--lp-now-safe-bottom,0px) pl-(--lp-now-safe-left,0px) text-ink data-backdrop:[--color-muted:color-mix(in_oklab,var(--color-muted-strong)_90%,var(--color-surface))]",
    // Over the grid, which reaches up behind it where it scrolls.
    top: "relative z-1 flex h-14 shrink-0 items-center gap-2 px-3",
    playingFrom: "min-w-0 flex-1 lp-cut text-center text-sm font-medium text-muted",
    close: "size-11 rounded-pill",
    body: "lp-now-body",
    cover: "rounded-card shadow-panel",
    header: "min-w-0 items-center gap-3",
    title: "",
    artist: "",
    notice: "",
    live: "",
    pane: "flex min-h-0 min-w-0 flex-col",
    heading: "",
    deck: "@container flex min-w-0 flex-col gap-2",
    tools: "flex items-center justify-end gap-1",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <LpContextMenu :items="mainMenu">
  <section ref="rootEl" @contextmenu.capture="yieldMenu" :class="rootClass" :aria-label="text.nowPlaying" data-lp-now-playing data-part="root" :data-backdrop="backdrop || undefined" v-bind="rest">
    <slot name="background" v-bind="scope"><PlayerBackdrop v-if="backdrop" :player="scope.player" /></slot>
    <slot v-bind="scope">
    <slot name="top" v-bind="scope">
      <div :class="ui.top" data-part="top">
        <LpButton v-if="closable" variant="ghost" square :class="ui.close" data-part="close" :aria-label="text.close" :title="text.close" @click="emit('close')"><LpIcon name="lucide:chevron-down" :size="22" /></LpButton>
        <span :class="ui.playingFrom" data-part="playingFrom">{{ playingFrom ?? text.nowPlaying }}</span>
        <span v-if="closable" class="w-11" aria-hidden="true" />
      </div>
    </slot>
    <div class="lp-now-box">
      <div ref="body" :class="ui.body" :data-open="open || undefined" data-part="body">
        <LpContextMenu :items="trackMenu" :title="track ? titleOf(track) : undefined">
        <div class="lp-now-cover" data-moves="scale" data-player-cover @wheel="onCoverWheel">
          <slot name="cover" v-bind="scope"><slot name="cover-art" v-bind="scope"><LpCoverArt :src="track?.cover" :seed="track?.album ?? track?.id" :class="[ui.cover, 'lp-now-art']" data-part="cover" /></slot></slot>
        </div>
        </LpContextMenu>
        <LpContextMenu :items="trackMenu" :title="track ? titleOf(track) : undefined">
        <div :class="[ui.header, 'lp-now-title']" data-moves data-part="header">
          <slot name="title" v-bind="scope"><PlayerTitle class="flex-1" :scope="scope" :text="text" :ui="ui" large>
              <template v-if="slots['title-lines']" #lines="given"><slot name="title-lines" v-bind="given" /></template>
              <template v-if="slots.notice" #notice="given"><slot name="notice" v-bind="given" /></template>
              <template v-if="slots.live" #live="given"><slot name="live" v-bind="given" /></template>
            </PlayerTitle></slot>
          <slot name="actions" v-bind="scope" />
        </div>
        </LpContextMenu>
        <Transition v-bind="FADE">
          <div v-if="open" :class="[ui.pane, 'lp-now-pane']" data-part="pane">
            <Transition v-bind="FADE" mode="out-in">
              <!-- The kit's own panes cut where they scroll, and what floats over them keeps its shadow; one of the app's is held to its place here. -->
              <div :key="view" :class="['flex min-h-0 flex-1 flex-col', slots.pane || slots[`${view}-panel`] ? 'overflow-hidden' : '']">
                <slot name="pane" v-bind="scope">
                  <PlayerPane v-if="view === 'queue' || view === 'lyrics' || view === 'chapters'" :view="view as 'queue'" :scope="scope" :text="text" :labels="labels" large heading :heading-class="ui.heading" scrolls>
                    <template v-if="slots[`${view}-panel`]" #panel="given"><slot :name="`${view}-panel`" v-bind="given" /></template>
                  </PlayerPane>
                </slot>
              </div>
            </Transition>
          </div>
        </Transition>
        <div :class="[ui.deck, 'lp-now-deck']" ref="deckEl" data-moves data-part="deck">
          <slot name="seek" v-bind="scope"><LpPlayerSeek :player="player" times="below" :labels="labels">
              <template v-if="slots['seek-rail']" #rail="given"><slot name="seek-rail" v-bind="given" /></template>
              <template v-if="slots.live" #live="given"><slot name="live" v-bind="given" /></template>
            </LpPlayerSeek></slot>
          <LpPlayerControls v-if="controls.length" :player="player" size="lg" :items="controls" :labels="labels">
            <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
          </LpPlayerControls>
          <LpPlayerControls v-if="tools.length" :class="ui.tools" :player="player" size="lg" :items="tools" :labels="labels" data-part="tools">
            <template v-for="name in passed" :key="name" #[name]="given"><slot :name="name" v-bind="given" /></template>
          </LpPlayerControls>
        </div>
      </div>
    </div>
    </slot>
    <LpShortcutsDialog v-if="helped" v-model:open="help" live :title="text.keys" />
  </section>
  </LpContextMenu>
</template>

<style>
/*
 * In the components layer, so a class from `ui` or the app wins. --lp-now-deck
 * is the room everything but the cover takes; --lp-now-column the width the
 * cover, the seek bar and the buttons share.
 */
@layer components {
  .lp-now-box {
    container: lp-now / size;
    flex: 1;
    min-height: 0;
  }
  .lp-now-body {
    --lp-now-deck: 20.5rem;
    --lp-now-glow: 2rem;
    --lp-now-wide: 30rem;
    --lp-now-side: max(1.25rem, (100cqw - var(--lp-now-wide)) / 2 + 1.25rem);
    --lp-now-column: clamp(18rem, 100cqh - var(--lp-now-deck), max(34rem, 54cqh));
    position: relative;
    display: grid;
    box-sizing: border-box;
    height: 100%;
    margin-inline: auto;
    padding: 0 1.25rem 1.25rem;
    gap: 1rem 0.75rem;
    max-width: var(--lp-now-wide);
    grid-template: "cover" minmax(0, 1fr) "title" auto "deck" auto / minmax(0, 1fr);
  }
  .lp-now-cover {
    grid-area: cover;
    container-type: size;
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
  }
  .lp-now-art {
    width: min(100cqw, 100cqh);
  }
  .lp-now-title {
    display: flex;
    grid-area: title;
  }
  .lp-now-pane {
    grid-area: pane;
    margin-inline: -0.75rem;
  }
  .lp-now-deck {
    grid-area: deck;
  }
  /* The pane takes the cover's room and the cover the corner by the title. */
  .lp-now-body[data-open] {
    grid-template: "cover title" auto "pane pane" minmax(6rem, 1fr) "deck deck" auto / 3.5rem minmax(0, 1fr);
  }
  .lp-now-body[data-open] .lp-now-cover {
    height: 3.5rem;
  }

  /* Wide and tall: the column in the middle, or at the side of the pane. */
  @container lp-now (min-width: 56rem) and (min-height: 39rem) {
    .lp-now-body {
      gap: 1.5rem 3.5rem;
      padding: 1rem 2.5rem 2.5rem;
      max-width: calc(var(--lp-now-column) + 5rem);
      align-content: center;
      grid-template: "cover" var(--lp-now-column) "title" auto "deck" auto / minmax(0, 1fr);
    }
    .lp-now-body[data-open] {
      max-width: 84rem;
      grid-template: "cover pane" var(--lp-now-column) "title pane" auto "deck pane" auto / var(--lp-now-column) minmax(0, 1fr);
    }
    .lp-now-body[data-open] .lp-now-cover {
      height: auto;
    }
    .lp-now-pane {
      margin-inline: 0;
      /* As tall as the column beside it, never taller for what it holds. */
      contain: size;
    }
  }

  /* Low, whatever its width. */
  @container lp-now (max-height: 38.99rem) {
    .lp-now-body {
      /*
       * Text at twice its size: the last row is a scroll away, not cut off.
       * What scrolls also cuts, so it goes to the edges of the view and up
       * behind the top line, with that much padding: the cover's shadow and
       * the focus rings have their room, and nothing stands anywhere else.
       */
      overflow-y: auto;
      left: calc(-1 * var(--lp-now-safe-left, 0px));
      width: calc(100% + var(--lp-now-safe-left, 0px) + var(--lp-now-safe-right, 0px));
      max-width: none;
      height: calc(100% + var(--lp-now-glow) + var(--lp-now-safe-bottom, 0px));
      margin-top: calc(-1 * var(--lp-now-glow));
      padding: var(--lp-now-glow) calc(var(--lp-now-side) + var(--lp-now-safe-right, 0px)) calc(1.25rem + var(--lp-now-safe-bottom, 0px)) calc(var(--lp-now-side) + var(--lp-now-safe-left, 0px));
      scrollbar-width: none;
    }
    :where([dir="rtl"]) .lp-now-body {
      left: var(--lp-now-safe-right, 0px);
    }
  }

  /* Low and wide: a phone on its side, a short window. The cover beside the controls. */
  @container lp-now (max-height: 38.99rem) and (min-width: 34rem) {
    .lp-now-body {
      --lp-now-wide: 60rem;
      gap: 0.75rem 2rem;
      align-content: safe center;
      grid-template: "cover title" auto "cover deck" auto / minmax(0, min(100cqh - 1.5rem, 42cqw)) minmax(0, 1fr);
    }
    .lp-now-body[data-open] {
      grid-template: "cover title pane" auto "deck deck pane" minmax(0, 1fr) / 3.5rem minmax(0, 1fr) minmax(0, 1.1fr);
      gap: 0.75rem;
    }
    .lp-now-body[data-open] .lp-now-deck {
      align-self: end;
    }
    .lp-now-pane {
      margin-inline: 1rem 0;
      contain: size;
    }
  }

  /* Low and wide, with room yet for a cover worth looking at: it stays large over the deck, the pane beside both. */
  @container lp-now (min-height: 26rem) and (max-height: 38.99rem) and (min-width: 34rem) {
    .lp-now-body[data-open] {
      grid-template: "cover pane" minmax(0, 1fr) "title pane" auto "deck pane" auto / minmax(0, 1fr) minmax(0, 1.1fr);
    }
    .lp-now-body[data-open] .lp-now-cover {
      height: auto;
      justify-items: start;
    }
  }

  /* Small both ways: a little window. The cover beside the title, the deck under it. */
  @container lp-now (max-height: 26rem) and (max-width: 33.99rem) {
    .lp-now-body:not([data-open]) {
      align-content: center;
      grid-template: "cover title" auto "deck deck" auto / 5.5rem minmax(0, 1fr);
    }
    .lp-now-body:not([data-open]) .lp-now-cover {
      height: 5.5rem;
    }
    /* No room for both: what was asked for, and the transport. */
    .lp-now-body[data-open] {
      grid-template: "pane" minmax(6rem, 1fr) "deck" auto / minmax(0, 1fr);
    }
    .lp-now-body[data-open] > :is(.lp-now-cover, .lp-now-title) {
      display: none;
    }
  }
}
</style>
