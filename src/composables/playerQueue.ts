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

export type RepeatMode = "off" | "all" | "one"

/** One track, as the app describes it. Only `id` and `title` are required. */
export interface PlayerTrack {
  id: string
  title: string
  artist?: string
  album?: string
  /** Address of the sound. Leave it out when `resolve` finds it, or when the app's own engine plays by `id`. */
  src?: string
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
  /** Loudness for `<LpPlayerSeek look="wave">`: one byte per step, evenly over the track, as numbers or base64 (`audioLevels`). */
  levels?: Uint8Array | readonly number[] | string
  /** Cannot be played (gone, not in this region): shown dimmed and passed over. */
  unavailable?: boolean
}

/** A chapter runs from `start` (seconds) to the next one. */
export interface PlayerChapter {
  start: number
  title: string
}

/** One line of lyrics; without `time` (seconds) it is shown but not followed. */
export interface LyricLine {
  time?: number
  text: string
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

/* [mm:ss.xx], several of which may open one line. */
const STAMP = /\[(\d+):(\d{1,2}(?:[.:]\d+)?)\]/g

/** Lyrics as lines: LRC text is split and sorted by time, plain text keeps its lines without times. */
export function parseLyrics(source: PlayerTrack["lyrics"]): readonly LyricLine[] {
  if (!source) return []
  if (typeof source !== "string") return source
  const offset = Number(source.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000
  const timed: { time: number; text: string }[] = []
  const plain: LyricLine[] = []
  for (const raw of source.split(/\r?\n/)) {
    if (/^\s*\[[a-z]+:.*\]\s*$/i.test(raw)) continue
    const stamps = [...raw.matchAll(STAMP)]
    const text = raw.replace(STAMP, "").trim()
    for (const [, minutes, seconds] of stamps) {
      timed.push({ time: Math.max(0, Number(minutes) * 60 + Number(seconds!.replace(":", ".")) - offset), text })
    }
    if (!stamps.length) plain.push({ text })
  }
  if (timed.length) return timed.sort((a, b) => a.time - b.time)
  while (plain.length && !plain[0]!.text) plain.shift()
  while (plain.length && !plain[plain.length - 1]!.text) plain.pop()
  return plain
}

/** The line being sung at `time`, or -1 before the first and for lyrics without times. */
export function lineAt(lines: readonly LyricLine[], time: number): number {
  let found = -1
  for (let i = 0; i < lines.length; i++) {
    const at = lines[i]!.time
    if (at === undefined) continue
    if (at > time) break
    found = i
  }
  return found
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

export function saveQueue(state: QueueState, at: number): SavedQueue | null {
  if (!state.entries.length) return null
  const from = Math.max(0, Math.min(state.index - 50, state.entries.length - KEPT))
  const kept = state.entries.slice(from, from + KEPT)
  const places = new Map(kept.map((entry, i) => [entry.key, i]))
  return {
    // A Uint8Array does not survive JSON, and the levels are the app's to give again.
    tracks: kept.map(({ track: { levels: _, ...track } }) => track),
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
