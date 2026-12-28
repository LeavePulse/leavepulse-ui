/* The player's right-click menus as data: what each part offers, with its key beside it. */
import type { AudioPlayer, PlayerSleep } from "../composables/useAudioPlayer"
import type { PlayerTrack } from "../composables/playerQueue"
import { firstCombo, type PlayerHotkey, type PlayerKeyMap } from "../composables/usePlayerHotkeys"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import type { NowPlayingView } from "./playerParts"
import type { PlayerLabels } from "./playerProp"
import type { PlayerUndoActions } from "./playerUndo"
import { speedItems } from "./speed"
import { formatTime } from "./timeSpan"

/** The speeds the player offers. */
export const PLAYER_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const
const SLEEPS = [15, 30, 45, 60] as const

export interface MenuContext {
  player: AudioPlayer
  text: PlayerLabels
  keys: PlayerKeyMap
  copy: (words: string) => void
  /** Taking things out of the queue, so they can be put back. */
  taking: PlayerUndoActions
  show?: (view: NowPlayingView) => void
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.005
const keyed = (keys: PlayerKeyMap, name: PlayerHotkey) => firstCombo(keys[name])
/** The next group of a menu starts with a line over it. */
export const apart = (items: ContextMenuItemDef[]): ContextMenuItemDef[] => items.map((item, i) => (i ? item : { ...item, separatorBefore: true }))
export const clock = (seconds: number): string => formatTime(Math.floor(seconds) * 1000, "clock")

export const rateItems = ({ player, text }: Pick<MenuContext, "player" | "text">): ContextMenuItemDef[] =>
  speedItems(PLAYER_RATES, player.rate.value, text.normalSpeed, player.setRate)

export const repeatItems = ({ player, text }: Pick<MenuContext, "player" | "text">): ContextMenuItemDef[] =>
  ([["off", text.repeatOff], ["all", text.repeatAll], ["one", text.repeatOne]] as const).map(([mode, label]) => ({ label, selected: player.repeat.value === mode, onSelect: () => player.setRepeat(mode) }))

export function volumeItems({ player, text, keys }: Omit<MenuContext, "taking">): ContextMenuItemDef[] {
  const { muted, volume } = player
  return [
    ...[1, 0.75, 0.5, 0.25].map((level) => ({ label: `${level * 100}%`, selected: !muted.value && near(volume.value, level), onSelect: () => player.setVolume(level) })),
    { label: text.mute, icon: "lucide:volume-x", shortcut: keyed(keys, "mute"), checked: muted.value, separatorBefore: true, onSelect: () => player.setMuted(!muted.value) },
  ]
}

const isSleep = (sleep: PlayerSleep | null, minutes: number | "track") => sleep?.after === minutes
function sleepItems({ player, text }: MenuContext): ContextMenuItemDef[] {
  const sleep = player.sleep.value
  return [
    { label: text.sleepOff, selected: !sleep, onSelect: () => player.setSleep(null) },
    ...SLEEPS.map((minutes) => ({ label: text.sleepMinutes.replace("{minutes}", String(minutes)), selected: isSleep(sleep, minutes), onSelect: () => player.setSleep(minutes) })),
    { label: text.sleepTrack, selected: isSleep(sleep, "track"), onSelect: () => player.setSleep("track") },
  ]
}

export const clearItem = (text: PlayerLabels, taking: PlayerUndoActions): ContextMenuItemDef => ({ label: text.clearQueue, icon: "lucide:trash-2", onSelect: taking.clear })

/** The bar's and the full view's own menu. */
export function playerItems(context: MenuContext): ContextMenuItemDef[] {
  const { player, text, keys, show, taking } = context
  const track = player.track.value
  if (!track) return []
  return [
    { label: player.showsPause.value ? text.pause : text.play, icon: player.showsPause.value ? "lucide:pause" : "lucide:play", shortcut: keyed(keys, "toggle"), onSelect: player.toggle },
    { label: text.next, icon: "lucide:step-forward", shortcut: keyed(keys, "next"), disabled: !player.hasNext.value, onSelect: player.next },
    { label: text.previous, icon: "lucide:step-back", shortcut: keyed(keys, "previous"), disabled: !player.hasPrevious.value, onSelect: player.previous },
    { label: text.shuffle, icon: "lucide:shuffle", shortcut: keyed(keys, "shuffle"), checked: player.shuffle.value, separatorBefore: true, onSelect: () => player.setShuffle(!player.shuffle.value) },
    { label: text.repeat, icon: "lucide:refresh-cw", children: repeatItems(context) },
    { label: text.speed, icon: "lucide:gauge", children: rateItems(context) },
    { label: text.volume, icon: "lucide:volume-2", children: volumeItems(context) },
    ...(show
      ? apart([
          { label: text.queue, icon: "lucide:list", shortcut: keyed(keys, "queue"), onSelect: () => show("queue") },
          { label: text.lyrics, icon: "lucide:mic", shortcut: keyed(keys, "lyrics"), disabled: !track.lyrics, onSelect: () => show("lyrics") },
        ])
      : []),
    clearItem(text, taking),
    { label: text.sleepTimer, icon: "lucide:moon", separatorBefore: true, children: sleepItems(context) },
    { label: text.copyTitle, icon: "lucide:copy", onSelect: () => context.copy(titleOf(track)) },
  ]
}
export const titleOf = (track: PlayerTrack): string => [track.artist, track.title].filter(Boolean).join(" - ")

/** The cover and the title: what a row of the queue offers for the track being played. */
export function currentItems(context: MenuContext): ContextMenuItemDef[] {
  const { player, text, keys, copy, taking } = context
  const entry = player.entry.value
  if (!entry) return []
  return [
    { label: player.showsPause.value ? text.pause : text.play, icon: player.showsPause.value ? "lucide:pause" : "lucide:play", shortcut: keyed(keys, "toggle"), onSelect: player.toggle },
    { label: text.playNext, icon: "lucide:arrow-right", onSelect: () => player.add(entry.track, "next") },
    { label: text.addToQueue, icon: "lucide:plus", onSelect: () => player.add(entry.track) },
    { label: text.remove, icon: "lucide:x", onSelect: () => taking.remove(entry.key) },
    { label: text.copyTitle, icon: "lucide:copy", separatorBefore: true, onSelect: () => copy(titleOf(entry.track)) },
  ]
}

export const seekItems = ({ player, text, copy }: Omit<MenuContext, "taking">, at: number): ContextMenuItemDef[] => [
  { label: text.goTo.replace("{time}", clock(at)), icon: "lucide:arrow-right", onSelect: () => player.seek(at) },
  { label: text.copyTime, icon: "lucide:clock", onSelect: () => copy(clock(at)) },
]

export const lineItems = ({ text, copy }: Pick<MenuContext, "text" | "copy">, line: string, all: string, go?: () => void): ContextMenuItemDef[] => [
  ...(go ? [{ label: text.playFromHere, icon: "lucide:play", onSelect: go }] : []),
  { label: text.copyLine, icon: "lucide:copy", disabled: !line, onSelect: () => copy(line) },
  { label: text.copyLyrics, icon: "lucide:clipboard-list", onSelect: () => copy(all) },
]
