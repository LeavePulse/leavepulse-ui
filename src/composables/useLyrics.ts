import { computed, getCurrentScope, onScopeDispose, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type ShallowRef } from "vue"
import { isTtml, parseLyrics } from "./lyricText"
import { lyricRows, nextChange, rowsAt, type LyricLine, type LyricRow } from "./lyrics"
import type { AudioPlayer } from "./useAudioPlayer"

/*
 * Lyrics on a clock, with no look of their own: which rows are being sung,
 * and a frame call for what fills up inside them.
 *
 *   const { rows, active, position, onFrame } = useLyrics({ player })
 *   onFrame((time) => paint(time))
 *
 * The change of a row is waited for with one timer. Frames are asked for only
 * while something listens, the sound moves and `enabled` says somebody can see
 * it, so a paused song or a hidden window costs nothing.
 */
export interface UseLyricsOptions {
  /** LRC, TTML, plain text or lines. Left out, the player's track's own. */
  lyrics?: MaybeRefOrGetter<string | readonly LyricLine[] | undefined>
  player?: AudioPlayer
  /** Seconds, for a clock that is not a player's. */
  time?: MaybeRefOrGetter<number | undefined>
  /** Seconds the words are late against the sound: a positive number brings them forward. */
  offset?: MaybeRefOrGetter<number | undefined>
  /** False while nobody can see it: no frames. */
  enabled?: MaybeRefOrGetter<boolean>
}

export interface UseLyrics {
  lines: ShallowRef<readonly LyricLine[]>
  rows: ComputedRef<readonly LyricRow[]>
  /** False for plain text: there is nothing to follow. */
  timed: ComputedRef<boolean>
  /** Rows being sung now; several when voices overlap. */
  active: ShallowRef<readonly number[]>
  /** The row to keep in view: the first one being sung, or the last one that was. */
  focus: ShallowRef<number>
  /** The time inside the lyrics, with `offset` counted in. */
  position: () => number
  /** Called every frame while the song moves, and once after any jump or pause. Returns a way to stop. */
  onFrame: (paint: (time: number) => void) => () => void
  /** Look at the clock again, after a seek the player has not reported yet. */
  refresh: () => void
}

/** A row lights a moment early: the eye should be there before the voice. */
const LEAD = 0.2

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((n, i) => n === b[i])

export function useLyrics(options: UseLyricsOptions): UseLyrics {
  const { player } = options
  const own = () => toValue(options.time)
  const lines = shallowRef<readonly LyricLine[]>([])
  const rows = computed(() => lyricRows(lines.value))
  const timed = computed(() => rows.value.some((row) => row.from !== undefined))
  const active = shallowRef<readonly number[]>([])
  const focus = shallowRef(-1)

  const position = () => (own() ?? player?.position() ?? 0) + (toValue(options.offset) ?? 0)
  const moving = () => own() === undefined && player?.status.value === "playing"

  const painters = new Set<(time: number) => void>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let frame = 0

  function refresh() {
    clearTimeout(timer)
    const time = position()
    const found = rowsAt(rows.value, time, LEAD)
    if (!same(found, active.value)) active.value = found
    let last = found[0] ?? -1
    if (last < 0) rows.value.forEach((row, i) => row.from !== undefined && row.from <= time + LEAD && (last = i))
    focus.value = last
    if (moving()) {
      const next = nextChange(rows.value, time, LEAD)
      if (next !== undefined) timer = setTimeout(refresh, Math.max(16, ((next - time) / player!.rate.value) * 1000))
    }
    paint()
  }
  function paint() {
    const time = position()
    for (const painter of painters) painter(time)
    turn()
  }
  function turn() {
    if (frame || !painters.size || !moving() || toValue(options.enabled) === false || typeof requestAnimationFrame === "undefined") return
    frame = requestAnimationFrame(() => {
      frame = 0
      paint()
    })
  }
  function onFrame(painter: (time: number) => void) {
    painters.add(painter)
    painter(position())
    turn()
    return () => void painters.delete(painter)
  }

  watch(
    () => toValue(options.lyrics) ?? (own() === undefined ? player?.track.value?.lyrics : undefined),
    (source, _, onCleanup) => {
      lines.value = parseLyrics(source)
      if (typeof source !== "string" || !isTtml(source)) return
      let current = true
      onCleanup(() => (current = false))
      void import("./lyricTtml").then(({ parseTtml }) => current && (lines.value = parseTtml(source)))
    },
    { immediate: true },
  )
  watch([rows, own, () => toValue(options.offset), () => player?.time.value, () => player?.status.value, () => player?.rate.value, () => toValue(options.enabled)], refresh, { immediate: true })
  function stop() {
    clearTimeout(timer)
    if (frame) cancelAnimationFrame(frame)
    painters.clear()
  }
  if (getCurrentScope()) onScopeDispose(stop)
  return { lines, rows, timed, active, focus, position, onFrame, refresh }
}
