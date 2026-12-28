import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "../components/playerProp"
import { MEDIA_KEYS, type MediaKey } from "./mediaKeys"
import type { AudioPlayer } from "./useAudioPlayer"
import { parseCombo, useHotkeys, type HotkeyBinding } from "./useHotkeys"
import { useLabels } from "./useLpConfig"

/*
 * Keys for a music player:
 *
 *   usePlayerHotkeys()                                  the app's player, from anywhere
 *   usePlayerHotkeys({ scope: el })                     only while the focus is inside
 *   usePlayerHotkeys({ keys: { next: "N", mute: false, like: { combo: "H", label: "Like", run } } })
 *
 * LpPlayerBar and LpNowPlaying bind them for the focus inside by themselves;
 * their `hotkeys` prop takes them to the whole app.
 *
 * They are ordinary useHotkeys bindings: out of text fields and out from under
 * dialogs, by the key's place on a Cyrillic or Greek layout, in the app's key
 * reference with the Mac's own signs. A key a focused control needs (Space on
 * a button, arrows on a slider) is left to that control, and from anywhere the
 * plain up and down arrows stay the page's.
 */

export type PlayerHotkey = MediaKey | "previous" | "next" | "shuffle" | "repeat" | "queue" | "lyrics" | "undo" | "help"

/** A key of the app's own among the player's. */
export interface PlayerKeyAction {
  combo: string | readonly string[]
  /** How the key reference names it. */
  label: string
  run: (player: AudioPlayer) => void
}
/** A key, several, or false for none. */
export type PlayerKey = string | readonly string[] | false
export type PlayerKeyMap = { readonly [name in PlayerHotkey]?: PlayerKey } & { readonly [name: string]: PlayerKey | PlayerKeyAction | undefined }

export const PLAYER_HOTKEYS: Record<PlayerHotkey, PlayerKey> = {
  ...MEDIA_KEYS,
  // Shift frees the arrow from the page where the keys work from anywhere.
  volumeUp: ["Up", "Shift+Up"],
  volumeDown: ["Down", "Shift+Down"],
  previous: ["Shift+Left", "Shift+P"],
  next: ["Shift+Right", "Shift+N"],
  shuffle: "S",
  repeat: "R",
  queue: "Q",
  lyrics: "T",
  // The last removal from the queue; only with the focus in the player, wherever the other keys work.
  undo: "Ctrl+Z",
  help: "?",
}

export interface PlayerHotkeysOptions {
  player?: AudioPlayer
  /** Other keys, false to leave one out, and actions of your own. */
  keys?: MaybeRefOrGetter<PlayerKeyMap | undefined>
  enabled?: MaybeRefOrGetter<boolean>
  /** Only while the focus is inside this element; none is the whole window. */
  scope?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** The player's own box, where the plain up and down arrows are its volume even when the keys work from anywhere. */
  home?: () => HTMLElement | null | undefined
  /** The queue, lyrics and full view keys. Without it they are not bound. */
  onView?: (view: "lyrics" | "queue" | "full") => void
  /** The key that shows the list of keys. Without it the key is not bound. */
  onHelp?: () => void
  /** The key that puts back what was taken out of the queue. The player's own `undo` when left out. */
  onUndo?: () => unknown
  labels?: MaybeRefOrGetter<Partial<PlayerLabels> | undefined>
}

const PRESSED = "button, a[href], summary, [role=button], [role=menuitem], [role=option], [role=tab], [role=switch], [role=checkbox]"
const MOVED = "[role=slider], [role=listbox], [role=option], [role=menu], [role=tablist], [role=radiogroup], [role=grid], [role=tree], [role=spinbutton], video, audio"
const LAYERS = "[role=menu], [role=dialog], [role=alertdialog], [role=listbox]"
const HELD = new Set(["back", "forward", "rewind", "skip", "volumeUp", "volumeDown"])

const listOf = (key: PlayerKey | undefined): readonly string[] => (!key ? [] : typeof key === "string" ? [key] : key)
/** The key to write beside an action. */
export const firstCombo = (key: PlayerKey | PlayerKeyAction | undefined): string | undefined => listOf(isAction(key) ? key.combo : key)[0]
const isAction = (key: PlayerKey | PlayerKeyAction | undefined): key is PlayerKeyAction => typeof key === "object" && "run" in key

/** Answers the keys in use, by action, for tips and menus. */
export function usePlayerHotkeys(options: PlayerHotkeysOptions = {}): ComputedRef<PlayerKeyMap> {
  const player = playerOf(options.player)
  const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => toValue(options.labels))
  const keys = computed<PlayerKeyMap>(() => ({ ...PLAYER_HOTKEYS, ...toValue(options.keys) }))

  function when(event: KeyboardEvent): boolean {
    if (event.defaultPrevented || !(player.entries.value.length || player.undoable.value)) return false
    const target = event.target as Element | null
    // An open menu or dialog has the keyboard, but for the one the player stands in and what its own buttons opened.
    const layer = target?.closest?.(LAYERS)
    const home = options.home?.()
    if (layer && home && !layer.contains(home) && !(layer.role === "dialog" && layer.id && home.querySelector(`[aria-controls="${CSS.escape(layer.id)}"]`))) return false
    const theirs = event.key === " " || event.key === "Enter" ? PRESSED : event.key.startsWith("Arrow") ? MOVED : null
    if (theirs && target?.closest?.(theirs)) return false
    return !/^Arrow(Up|Down)$/.test(event.key) || event.shiftKey || !!toValue(options.scope) || !!options.home?.()?.contains(target)
  }

  /* The page has an undo of its own. */
  const undoes = (event: KeyboardEvent) => when(event) && !!player.undoable.value && (!!toValue(options.scope) || !!options.home?.()?.contains(event.target as Node | null))

  const bindings = computed<HotkeyBinding[]>(() => {
    const t = text.value
    const { onView, onHelp } = options
    const view = (name: "lyrics" | "queue" | "full") => onView && (() => onView(name))
    const acts: Record<Exclude<PlayerHotkey, "jump">, [string, (() => void) | undefined]> = {
      toggle: [t.playPause, player.toggle],
      back: [t.back.replace("{seconds}", "5"), () => player.seekBy(-5)],
      forward: [t.forward.replace("{seconds}", "5"), () => player.seekBy(5)],
      rewind: [t.back.replace("{seconds}", String(player.skipSeconds)), () => player.seekBy(-player.skipSeconds)],
      skip: [t.forward.replace("{seconds}", String(player.skipSeconds)), () => player.seekBy(player.skipSeconds)],
      previous: [t.previous, player.previous],
      next: [t.next, player.next],
      volumeUp: [t.volumeUp, () => player.setVolume(player.volume.value + 0.05)],
      volumeDown: [t.volumeDown, () => player.setVolume(player.volume.value - 0.05)],
      mute: [t.mute, () => player.setMuted(!player.muted.value)],
      shuffle: [t.shuffle, () => player.setShuffle(!player.shuffle.value)],
      repeat: [t.repeat, player.cycleRepeat],
      queue: [t.queue, view("queue")],
      lyrics: [t.lyrics, view("lyrics")],
      full: [t.open, view("full")],
      undo: [t.undo, "onUndo" in options ? options.onUndo : player.undo],
      help: [t.keys, onHelp],
    }
    const bind = (combo: string, label: string, run: () => void, repeat = false, shown = combo, only = when): HotkeyBinding => ({
      ...parseCombo(combo),
      repeat,
      help: { group: t.region, label, combo: shown },
      when: only,
      handler: run,
    })
    return Object.entries(keys.value).flatMap(([name, key]): HotkeyBinding[] => {
      if (isAction(key)) return listOf(key.combo).map((combo) => bind(combo, key.label, () => key.run(player)))
      if (name === "jump") return key ? Array.from({ length: 10 }, (_, tenth) => bind(String(tenth), t.jumpTo, () => player.seek((player.duration.value * tenth) / 10), false, "0-9")) : []
      const act = acts[name as keyof typeof acts]
      const run = act?.[1]
      return run ? listOf(key).map((combo) => bind(combo, act[0], run, HELD.has(name), combo, name === "undo" ? undoes : when)) : []
    })
  })
  useHotkeys(() => bindings.value, { enabled: options.enabled, scope: options.scope })
  return keys
}
