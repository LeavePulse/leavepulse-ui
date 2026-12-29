/*
 * The order an audio player plays in, apart from the sound, so its rules can
 * be tested without a browser. Pure functions over an immutable state.
 *
 * - Every place in the queue has a key of its own (`QueueEntry.key`): the
 *   same track queued twice is two rows, moved and removed on their own.
 * - Shuffle reorders only what has not played yet and keeps the current track
 *   where it is; `home` remembers each entry's place in the list as given, so
 *   turning shuffle off puts the order back, with tracks added meanwhile in
 *   the places they were added to.
 * - Under shuffle nothing plays twice before the queue ends: the order is
 *   dealt once, not drawn at every step. Repeating the queue deals again,
 *   and the last track never comes up first.
 */
import type { LyricLine } from "./lyrics"
import type { MediaInput } from "./mediaInput"

export type RepeatMode = "off" | "all" | "one"

/** One track, as the app describes it. Only `id` and `title` are required. */
export interface PlayerTrack {
  id: string
  title: string
  artist?: string
  album?: string
  /** The sound: an address, a file, a stream or the app's way to open one. Only an address outlives the visit in a remembered queue. Leave it out when `resolve` finds it, or when the app's own engine plays by `id`. */
  src?: MediaInput
  /** Address of the artwork. */
  cover?: string
  /** Length in seconds, shown before the file itself is known. */
  duration?: number
  /** A stream with no end: no seek bar, no length, a "Live" mark. */
  live?: boolean
  /** Lyrics: LRC text, plain text, or lines already split. */
  lyrics?: string | readonly LyricLine[]
  /** Named parts of a long recording (a podcast, an audiobook), in order. */
  chapters?: readonly PlayerChapter[]
  /** Loudness for `<LpPlayerSeek variant="wave">`: one byte per step, evenly over the track, as numbers or base64 (`audioLevels`). */
  levels?: Uint8Array | readonly number[] | string
  /** Several recordings heard as one, for `createMixEngine`: the voices of a call. The track's own `src` is then not used. */
  parts?: readonly PlayerPart[]
  /** Cannot be played (gone, not in this region): shown dimmed and passed over. */
  unavailable?: boolean
}

/** One of the recordings a track is made of. */
export interface PlayerPart {
  id: string
  /** Whose voice, what instrument. */
  title?: string
  /** Address of their picture. */
  cover?: string
  /** The sound, as a track's; leave it out when the engine's `resolve` finds it. */
  src?: MediaInput
  /** Where in the track it begins, in seconds (default 0). */
  offset?: number
  /** Its length in seconds. A file still being written, or one without a length inside, needs it. */
  duration?: number
  /** Where in the track the person was there at all, in seconds of the track, when that is not simply from `offset` to the end of the file. Drawn by LpPlayerVoices; the sound does not go by it. */
  spans?: readonly { start: number; end: number }[]
  /** How loud against the others: 1 as recorded, 2 twice as loud (default 1). */
  gain?: number
}

/** A chapter runs from `start` (seconds) to the next one. */
export interface PlayerChapter {
  start: number
  title: string
}

export interface QueueEntry {
  key: string
  track: PlayerTrack
}

export interface QueueState {
  /** In the order they play. */
  entries: readonly QueueEntry[]
  /** Keys in the order they were given; the same as `entries` while shuffle is off. */
  home: readonly string[]
  /** The current entry, -1 when nothing is chosen. */
  index: number
  shuffle: boolean
}

export const EMPTY_QUEUE: QueueState = { entries: [], home: [], index: -1, shuffle: false }

let serial = 0
const entryOf = (track: PlayerTrack): QueueEntry => ({ key: `${track.id}#${(serial++).toString(36)}`, track })

/** Fisher-Yates over a copy. */
function dealt<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** A new queue. Under shuffle the starting track comes first and the rest are dealt after it. */
export function createQueue(tracks: readonly PlayerTrack[], start = 0, shuffle = false, random = Math.random): QueueState {
  const entries = tracks.map(entryOf)
  const home = entries.map((entry) => entry.key)
  const index = entries.length ? Math.min(Math.max(0, start), entries.length - 1) : -1
  const plain: QueueState = { entries, home, index, shuffle: false }
  return shuffle ? setShuffle(plain, true, random) : plain
}

export function setShuffle(state: QueueState, on: boolean, random = Math.random): QueueState {
  if (state.shuffle === on) return state
  const current = state.entries[state.index]
  if (on) {
    const played = state.entries.slice(0, state.index + 1)
    return { ...state, shuffle: true, entries: [...played, ...dealt(state.entries.slice(state.index + 1), random)] }
  }
  const byKey = new Map(state.entries.map((entry) => [entry.key, entry]))
  const entries = state.home.map((key) => byKey.get(key)!)
  return { ...state, shuffle: false, entries, index: current ? entries.indexOf(current) : -1 }
}

/** Adds tracks right after the current one, or at the end. */
export function addTracks(state: QueueState, tracks: readonly PlayerTrack[], place: "next" | "end" = "end"): QueueState {
  const fresh = tracks.map(entryOf)
  const at = place === "next" ? state.index + 1 : state.entries.length
  const entries = [...state.entries.slice(0, at), ...fresh, ...state.entries.slice(at)]
  const current = state.entries[state.index]?.key
  const homeAt = place === "next" && current ? state.home.indexOf(current) + 1 : place === "next" ? 0 : state.home.length
  const home = [...state.home.slice(0, homeAt), ...fresh.map((entry) => entry.key), ...state.home.slice(homeAt)]
  return { ...state, entries, home }
}

/** Takes an entry out. Removing the current one leaves the next in its place. */
export function removeEntry(state: QueueState, key: string): QueueState {
  const at = state.entries.findIndex((entry) => entry.key === key)
  if (at < 0) return state
  const entries = state.entries.filter((entry) => entry.key !== key)
  const index = at < state.index ? state.index - 1 : Math.min(state.index, entries.length - 1)
  return { ...state, entries, home: state.home.filter((item) => item !== key), index }
}

/** `order` with `back` in it again: each after the nearest one before it that still stands, else before the nearest after. */
function putBack(order: readonly string[], before: readonly string[], back: ReadonlySet<string>): string[] {
  const out = [...order]
  before.forEach((key, at) => {
    if (!back.has(key) || out.includes(key)) return
    const earlier = before.slice(0, at).reverse().find((one) => out.includes(one))
    const later = before.slice(at + 1).find((one) => out.includes(one))
    out.splice(earlier !== undefined ? out.indexOf(earlier) + 1 : later !== undefined ? out.indexOf(later) : out.length, 0, key)
  })
  return out
}

/** Entries taken out go back among those that are there now, wherever these have moved. The current one stays the current one. */
export function restoreEntries(state: QueueState, before: QueueState, keys: readonly string[]): QueueState {
  const back = new Set(keys)
  const current = state.entries[state.index]
  const byKey = new Map([...before.entries, ...state.entries].map((entry) => [entry.key, entry]))
  const entries = putBack(state.entries.map((entry) => entry.key), before.entries.map((entry) => entry.key), back).map((key) => byKey.get(key)!)
  return { ...state, entries, home: putBack(state.home, before.home, back), index: current ? entries.indexOf(current) : -1 }
}

/** Moves an entry to `to`, its place in the result. Under shuffle the given order is left alone. */
export function moveEntry(state: QueueState, key: string, to: number): QueueState {
  const from = state.entries.findIndex((entry) => entry.key === key)
  if (from < 0) return state
  const current = state.entries[state.index]
  const entries = [...state.entries]
  const [moved] = entries.splice(from, 1)
  entries.splice(Math.min(Math.max(0, to), entries.length), 0, moved!)
  return {
    ...state,
    entries,
    home: state.shuffle ? state.home : entries.map((entry) => entry.key),
    index: current ? entries.indexOf(current) : -1,
  }
}

/** The next playable place in a direction, or -1. `wrap` goes round past the end. */
export function stepFrom(state: QueueState, direction: 1 | -1, wrap: boolean): number {
  const count = state.entries.length
  for (let step = 1; step <= count; step++) {
    const raw = state.index + step * direction
    if (!wrap && (raw < 0 || raw >= count)) return -1
    const at = ((raw % count) + count) % count
    if (!state.entries[at]!.track.unavailable) return at
  }
  return -1
}

/** The queue starts over: under shuffle it is dealt again, the last played not first. */
export function restart(state: QueueState, random = Math.random): QueueState {
  if (!state.shuffle || state.entries.length < 3) return { ...state, index: 0 }
  const last = state.entries[state.index]
  const entries = dealt(state.entries, random)
  if (entries[0] === last) entries.push(entries.shift()!)
  return { ...state, entries, index: 0 }
}

/** The chapter at `time`, or -1 before the first. */
export function chapterAt(chapters: readonly PlayerChapter[], time: number): number {
  let found = -1
  while (found + 1 < chapters.length && chapters[found + 1]!.start <= time) found++
  return found
}

/** What of a queue is kept between visits. */
export interface SavedQueue {
  /** In the order they play. */
  tracks: PlayerTrack[]
  /** Places in `tracks`, in the order they were given. */
  home: number[]
  index: number
  shuffle: boolean
  /** Seconds into the current track. */
  at: number
}

/** The most tracks kept: storage is small, and the ones around the current are what matters. */
const KEPT = 300

/* A file or a function does not survive JSON either; `resolve` finds the sound again. */
function withAddress<T extends { src?: MediaInput }>(one: T): T {
  return one.src === undefined || typeof one.src === "string" ? one : { ...one, src: undefined }
}

export function saveQueue(state: QueueState, at: number): SavedQueue | null {
  if (!state.entries.length) return null
  const from = Math.max(0, Math.min(state.index - 50, state.entries.length - KEPT))
  const kept = state.entries.slice(from, from + KEPT)
  const places = new Map(kept.map((entry, i) => [entry.key, i]))
  return {
    // A Uint8Array does not survive JSON, and the levels are the app's to give again.
    tracks: kept.map(({ track: { levels: _, ...track } }) => ({ ...withAddress(track), ...(track.parts && { parts: track.parts.map(withAddress) }) })),
    home: state.home.flatMap((key) => places.get(key) ?? []),
    index: state.index - from,
    shuffle: state.shuffle,
    at,
  }
}

export function isSavedQueue(value: unknown): value is SavedQueue {
  const v = value as SavedQueue | null
  return (
    !!v &&
    Array.isArray(v.tracks) &&
    v.tracks.length > 0 &&
    v.tracks.every((track) => typeof track?.id === "string" && typeof track.title === "string") &&
    Array.isArray(v.home) &&
    v.home.length === v.tracks.length &&
    new Set(v.home).size === v.home.length &&
    v.home.every((at) => at in v.tracks) &&
    Number.isInteger(v.index) &&
    v.index >= -1 &&
    v.index < v.tracks.length &&
    typeof v.at === "number"
  )
}

export function restoreQueue(saved: SavedQueue): QueueState {
  const entries = saved.tracks.map(entryOf)
  return { entries, home: saved.home.map((at) => entries[at]!.key), index: saved.index, shuffle: !!saved.shuffle }
}
