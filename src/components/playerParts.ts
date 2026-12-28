import { computed, getCurrentInstance, inject, provide, type ComputedRef, type InjectionKey, type Ref } from "vue"
import type { AudioPlayer, PlayerSleep, PlayerStatus } from "../composables/useAudioPlayer"
import type { PlayerChapter, PlayerTrack, QueueEntry, RepeatMode } from "../composables/playerQueue"
import { appleModifierLabel } from "../composables/useHotkeys"
import type { PlayerKeyMap } from "../composables/usePlayerHotkeys"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import type { PlayerUndo } from "./playerUndo"

/** What can stand beside the cover; any other name is the app's own, drawn by its `pane` slot. */
export type NowPlayingView = "cover" | "queue" | "lyrics" | "chapters" | (string & {})

/** A button the player knows how to draw. */
export type PlayerAction = "previous" | "back" | "play" | "forward" | "next" | "shuffle" | "repeat" | "rate" | "volume" | "lyrics" | "queue" | "chapters"
/**
 * How a button gives what it has:
 * - volume: `popover` (a slider over the button), `row` (always open), `slide` (opens in the row), `button` (mute alone)
 * - rate: `popover` (a menu), `row` (all speeds side by side), `button` (a press takes the next)
 * - repeat: `button` (a press takes the next), `popover` (a menu), `row`
 * - queue, lyrics, chapters: `popover`, `side` (a drawer), `view` (the full view)
 */
export type PlayerVariant = "popover" | "row" | "slide" | "button" | "side" | "view"
/** A button in a row: one of the player's own, one with a look, or a name of the app's, drawn by the slot of that name. */
export type PlayerItem = PlayerAction | (string & {}) | { action: PlayerAction; variant?: PlayerVariant }

const VIEW: readonly PlayerVariant[] = ["popover", "side", "view"]
/** The ways each action has; any other is not for it. */
const VARIANTS: Partial<Record<PlayerAction, readonly PlayerVariant[]>> = { volume: ["popover", "row", "slide", "button"], rate: ["popover", "row", "button"], repeat: ["button", "popover", "row"], lyrics: VIEW, queue: VIEW, chapters: VIEW }
export const hasVariant = (action: PlayerAction, variant: PlayerVariant | undefined): variant is PlayerVariant => !!variant && !!VARIANTS[action]?.includes(variant)

export const PLAYER_ACTIONS: ReadonlySet<string> = new Set<PlayerAction>(["previous", "back", "play", "forward", "next", "shuffle", "repeat", "rate", "volume", "lyrics", "queue", "chapters"])

/** What every slot of every player component is given: the player's state as plain values, always current, and what can be done with it. */
export interface PlayerScope {
  /** The player itself, for what is not below. */
  player: AudioPlayer
  track: PlayerTrack | null
  status: PlayerStatus
  /** The play button shows a pause. */
  playing: boolean
  /** Seconds; under a held seek bar, where it is held. */
  time: number
  duration: number
  buffered: number
  /** Played, from 0 to 1. */
  progress: number
  /** The seek bar is held. */
  dragging: boolean
  live: boolean
  /** From 0 to 1; stays while muted. */
  volume: number
  muted: boolean
  rate: number
  repeat: RepeatMode
  shuffle: boolean
  entries: readonly QueueEntry[]
  chapters: readonly PlayerChapter[]
  /** The place of the chapter being played, -1 without any. */
  chapter: number
  hasPrevious: boolean
  hasNext: boolean
  sleep: PlayerSleep | null
  /** What the player says about itself in words (a wait, an error, a track passed over); empty while all is well. */
  notice: string
  /** What stands beside the cover; null in the bar and on its own. */
  view: NowPlayingView | null
  toggle: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  seekBy: (seconds: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  setRate: (rate: number) => void
  setRepeat: (repeat: RepeatMode) => void
  toggleShuffle: () => void
  setSleep: AudioPlayer["setSleep"]
  retry: () => void
  /** Opens a view: in the bar the full view, in the full view what stands beside the cover. */
  show: (view: NowPlayingView) => void
  /** Closes the full view, or the popup the slot is in. */
  close: () => void
}
export type PlayerSlot = (props: PlayerScope) => unknown

const NOTHING = () => {}

/**
 * The scope as an object of getters: a slot that reads only the volume is not
 * drawn again for every second of the song. Bind it alone (`v-bind="scope"`),
 * a spread would read everything.
 */
export function playerScope(player: AudioPlayer, more: Partial<PlayerScope> = {}): PlayerScope {
  const refs = ["track", "status", "time", "duration", "buffered", "live", "volume", "muted", "rate", "repeat", "shuffle", "entries", "chapters", "chapter", "hasPrevious", "hasNext", "sleep"] as const
  const scope = {
    player,
    get playing() {
      return player.showsPause.value
    },
    get progress(): number {
      const { time, duration } = scope as unknown as PlayerScope
      return duration ? Math.min(1, time / duration) : 0
    },
    dragging: false,
    notice: "",
    view: null,
    toggle: player.toggle,
    next: player.next,
    previous: player.previous,
    seek: player.seek,
    seekBy: player.seekBy,
    setVolume: player.setVolume,
    toggleMute: () => player.setMuted(!player.muted.value),
    setRate: player.setRate,
    setRepeat: player.setRepeat,
    toggleShuffle: () => player.setShuffle(!player.shuffle.value),
    setSleep: player.setSleep,
    retry: player.retry,
    show: NOTHING,
    close: NOTHING,
  }
  for (const name of refs) Object.defineProperty(scope, name, { enumerable: true, configurable: true, get: () => player[name].value })
  // Descriptors, not values: a getter handed in stays one.
  Object.defineProperties(scope, Object.getOwnPropertyDescriptors(more))
  return scope as unknown as PlayerScope
}

const ARROWS: Record<string, string> = { Left: "←", Right: "→", Up: "↑", Down: "↓" }
/** An action's name with its key after it, for a tip. */
export const tipOf = (name: string, combo: string | undefined, apple: boolean): string =>
  combo ? `${name} (${combo.split("+").map((part) => ARROWS[part] ?? appleModifierLabel(part, apple)).join("+")})` : name

/** The kit's menu, none, or a function that gets the kit's items and answers the ones to show. */
export type PlayerMenu = boolean | ((items: ContextMenuItemDef[], scope: PlayerScope) => ContextMenuItemDef[])
/** The right-click menus by where they open: the player's body, the cover and the title, the seek bar, the volume, a line of the lyrics. */
export interface PlayerMenus {
  player?: PlayerMenu
  track?: PlayerMenu
  seek?: PlayerMenu
  volume?: PlayerMenu
  line?: PlayerMenu
}
/** What the wheel does over a part: the kit's way, nothing, or the app's own with the steps turned (up is positive). */
export type PlayerWheelAct = boolean | ((steps: number, scope: PlayerScope) => void)
export interface PlayerWheel {
  volume?: PlayerWheelAct
  seek?: PlayerWheelAct
  rate?: PlayerWheelAct
  /** Over the big cover; off by default, true turns the volume. */
  cover?: PlayerWheelAct
}

/** What PlayerTitle gives its owner to name. */
export type TitlePart = "title" | "artist" | "notice" | "live"

/** The bar or the full view a part stands in. */
export interface PlayerPlace {
  view: Readonly<Ref<NowPlayingView | null>>
  show: (view: NowPlayingView) => void
  close: () => void
  keys: ComputedRef<PlayerKeyMap>
  menus: ComputedRef<PlayerMenus>
  wheel: ComputedRef<PlayerWheel>
  undo?: ComputedRef<PlayerUndo | undefined>
  keepAwake?: ComputedRef<boolean | undefined>
}
const PLACE: InjectionKey<PlayerPlace> = Symbol("lp-player-place")
export const providePlace = (place: PlayerPlace): void => provide(PLACE, place)
export const usePlace = (): PlayerPlace | null => inject(PLACE, null)

/** The scope of a part standing wherever it stands. */
export function usePartScope(player: AudioPlayer, more: Partial<PlayerScope> = {}): PlayerScope {
  const place = usePlace()
  const base = {
    get view() {
      return place?.view.value ?? null
    },
    show: place?.show ?? NOTHING,
    close: place?.close ?? NOTHING,
  }
  Object.defineProperties(base, Object.getOwnPropertyDescriptors(more))
  return playerScope(player, base)
}

/**
 * What the app said about a part, the nearest first: the part's own prop where
 * it is written on it, the bar or the view it stands in, and last what the
 * prop is by default, for the whole app.
 */
export function useNearest<T>(prop: string, own: () => T | undefined, around: () => T | undefined): () => T | undefined {
  const instance = getCurrentInstance()
  return () => {
    const mine = own()
    return instance?.vnode.props?.[prop] === undefined ? (around() ?? mine) : (mine ?? around())
  }
}

/** The app's word on a menu: `prop` is where the component takes it. */
export function useMenu(name: keyof PlayerMenus, own: () => PlayerMenu | undefined, items: () => ContextMenuItemDef[], scope: PlayerScope, prop = "menu"): ComputedRef<ContextMenuItemDef[]> {
  const place = usePlace()
  const said = useNearest(prop, own, () => place?.menus.value[name])
  return computed(() => {
    const menu = said() ?? true
    return menu === false ? [] : menu === true ? items() : menu(items(), scope)
  })
}

/** The browser's own menu stays for selected text and for fields inside a slot. Bound in the capture phase, above every menu. */
export function yieldMenu(event: Event): void {
  const target = event.target as Element | null
  const picked = target?.ownerDocument.getSelection()
  if (target?.closest?.("input, textarea, [contenteditable='true']") || (picked && !picked.isCollapsed && picked.containsNode(target as Node, true))) event.stopPropagation()
}

/** The speed is written, not drawn: its button is as wide as the words. */
export const SPEED_BUTTON = "w-auto min-w-11 px-2 text-sm font-semibold tabular-nums"
export const WIDEST_SPEED = "1.25×"
