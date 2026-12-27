/*
 * Lyrics as data and as time, with no component in it.
 *
 * A line may know when it is sung, a word when it is, and a syllable inside
 * the word too; each level is used only where it is given. Two lines may
 * overlap (two voices), and a line may carry a backing line with times of its
 * own. All times are seconds.
 */

/** A piece of a word with its own time. The pieces of a word join into its text. */
export interface LyricSyllable {
  text: string
  start: number
  end: number
}

export interface LyricWord {
  text: string
  start: number
  end: number
  /** The next word follows without a space (Japanese, Chinese, a word cut by a hyphen). */
  joined?: boolean
  /** Only when the word is timed in more than one piece. */
  syllables?: readonly LyricSyllable[]
}

/** Words sung behind a line, with their own times: they may start before it and end after it. */
export interface LyricBacking {
  text: string
  start?: number
  end?: number
  words?: readonly LyricWord[]
}

/** One line of lyrics; without `start` it is shown but not followed. */
export interface LyricLine {
  start?: number
  /** When it is over. Left out, it lasts to the next line. */
  end?: number
  text: string
  /** Word by word times. Left out, the line lights up whole: no pace is invented. */
  words?: readonly LyricWord[]
  /** Who sings it, by name. The first voice keeps the near side, the second the far one. */
  voice?: string
  backing?: readonly LyricBacking[]
  /** The same line in other languages, by language code. */
  translations?: Readonly<Record<string, string>>
  /** How it sounds, written in another alphabet. */
  roman?: string
}

/** How a voice is shown. */
export interface LyricVoice {
  /** Over its first line, and again after another voice. */
  name?: string
  /** Any CSS colour, for its words as they are sung. */
  color?: string
  /** The near or the far side; by turns when left out. */
  side?: "start" | "end"
}

/** A line as it stands on the clock, or a wait long enough to be counted down. */
export interface LyricRow {
  /** Undefined for a wait. */
  line?: LyricLine
  from?: number
  to?: number
  /** When its last timed word is over: the row is never dark before that. */
  sung?: number
}

/** A pause shorter than this is a breath, not a wait: the line before it stays lit. */
export const WAIT_SECONDS = 4

const lastEnd = (line: LyricLine) => line.end ?? line.words?.at(-1)?.end

/** The backing may outlast its line; the pair is lit until both are over. */
const backingEnd = (line: LyricLine) => Math.max(0, ...(line.backing ?? []).map((b) => b.end ?? b.words?.at(-1)?.end ?? 0))
const backingStart = (line: LyricLine) => Math.min(Infinity, ...(line.backing ?? []).map((b) => b.start ?? b.words?.[0]?.start ?? Infinity))

/** Lines in the order they are sung, each with its span, and the waits between them. */
export function lyricRows(lines: readonly LyricLine[]): readonly LyricRow[] {
  if (!lines.some((line) => line.start !== undefined)) return lines.map((line) => ({ line }))
  const timed = lines.filter((line) => line.start !== undefined).sort((a, b) => a.start! - b.start!)
  const rows: LyricRow[] = []
  let over = 0
  timed.forEach((line, i) => {
    // A line with no text says only that the one before it is over.
    if (!line.text && !line.backing?.length) return
    const from = Math.min(line.start!, backingStart(line))
    if (from - over >= WAIT_SECONDS) rows.push({ from: over, to: from })
    const later = timed.slice(i + 1).filter((other) => other.start! > line.start!)
    let to = Math.max(from, lastEnd(line) ?? later[0]?.start ?? Infinity, backingEnd(line))
    // A short breath is not dark: the line stays lit until the next one.
    const next = later.find((other) => other.text)?.start
    if (next !== undefined && next > to && next - to < WAIT_SECONDS) to = next
    const sung = Math.max(line.words?.at(-1)?.end ?? 0, line.backing?.some((b) => b.words) ? backingEnd(line) : 0)
    rows.push({ line, from, to, ...(sung ? { sung } : {}) })
    over = Math.max(over, to)
  })
  return rows
}

/**
 * Which rows are being sung at `time`, in order; none in a pause. With `lead`
 * the change of a row comes that much early, for the eye to be there before
 * the voice; a row whose words are still being sung stays until they are over.
 */
export function rowsAt(rows: readonly LyricRow[], time: number, lead = 0): number[] {
  const found: number[] = []
  rows.forEach(({ from, to, sung }, i) => {
    if (from !== undefined && from <= time + lead && (time + lead < to! || time < (sung ?? 0))) found.push(i)
  })
  return found
}

/** The first moment after `time` when `rowsAt` changes. */
export function nextChange(rows: readonly LyricRow[], time: number, lead = 0): number | undefined {
  let next = Infinity
  for (const { from, to, sung } of rows) {
    if (from === undefined) continue
    for (const at of [from - lead, to! - lead, sung ?? 0]) if (at > time) next = Math.min(next, at)
  }
  return next === Infinity ? undefined : next
}

/** How much of a word is sung, 0 to 1, given the share of its width each syllable takes. */
export function wordShare(word: LyricWord, time: number, shares?: readonly number[]): number {
  if (time <= word.start) return 0
  if (time >= word.end) return 1
  const parts = word.syllables
  if (!parts?.length) return (time - word.start) / (word.end - word.start)
  const letters = parts.reduce((sum, part) => sum + part.text.length, 0) || 1
  let done = 0
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!
    const share = shares?.[i] ?? part.text.length / letters
    if (time < part.start) return done
    if (time < part.end) return done + share * ((time - part.start) / (part.end - part.start))
    done += share
  }
  return Math.min(1, done)
}

/**
 * An estimate of when each word of a line is sung, from its length: for lyrics that
 * only know their lines, and only when asked for. It never claims a held word.
 */
export function estimateWords(line: LyricLine, to: number): LyricWord[] {
  const from = line.start ?? 0
  const tokens = line.text.split(/\s+/).filter(Boolean)
  const weight = (token: string) => token.length + 1.5
  const all = tokens.reduce((sum, token) => sum + weight(token), 0)
  const length = Math.max(0.2, Math.min(to - from, all * 0.11) * 0.92)
  let at = from
  return tokens.map((text) => {
    const start = at
    at += (length * weight(text)) / all
    return { text, start, end: at }
  })
}
