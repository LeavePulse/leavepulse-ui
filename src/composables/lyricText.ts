import type { LyricBacking, LyricLine, LyricSyllable, LyricWord } from "./lyrics"

/*
 * Lyrics from text: plain, LRC, and LRC with a time for every word.
 *
 *   [00:12.00]A line
 *   [00:12.00]<00:12.00>Ev<00:12.30>ery <00:12.90>word<00:13.40>
 *   [00:12.00]v2: The other voice
 *   [bg: <00:12.40>behind <00:13.00>it<00:13.50>]      belongs to the line above
 *
 * The text comes from anywhere, so nothing in it is trusted: a time that makes
 * no sense is passed over and the words around it stay, and what comes out is
 * strings and numbers, never markup.
 */
const STAMP = /\[(\d{1,4}):(\d{1,2}(?:[.:]\d{1,6})?)\]/g
const OPENING = /^\s*\[(\d{1,4}):(\d{1,2}(?:[.:]\d{1,6})?)\]/
/** A time inside a line, in either bracket. */
const INSIDE = /[<[](\d{1,4}):(\d{1,2}(?:[.:]\d{1,6})?)[>\]]/
const VOICE = /^\s*(v\d{1,2}|[FMD])\s*:\s*/i
const BACKING = /^\s*(?:\[\d{1,4}:[\d.:]+\]\s*)?\[bg:\s*([\s\S]*)\]\s*$/i

const secondsOf = (minutes: string, seconds: string) => Number(minutes) * 60 + Number(seconds.replace(":", "."))

/** Letters that are written without spaces between words, where a line may break after any of them. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
/** Marks that must not begin a line. */
const CLOSING = /^[\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょァィゥェォッャュョ]+/u

/** A stretch of text sung from `start`; without `end` it lasts to the next one. */
export interface LyricPiece {
  text: string
  start: number
  end?: number
}

/** Timed pieces as words: a space ends a word, and pieces without one between them are its syllables. */
export function wordsOf(pieces: readonly LyricPiece[], end?: number): LyricWord[] {
  const spans: { text: string; start: number; end: number; opens: boolean }[] = []
  let opens = true
  pieces.forEach((piece, i) => {
    const start = piece.start
    const till = Math.max(start, piece.end ?? pieces[i + 1]?.start ?? end ?? start + 0.4)
    // The spaces round a word take no time.
    const length = piece.text.trim().length || 1
    let at = piece.text.trimStart().length - piece.text.length
    for (const token of piece.text.split(/(\s+)/)) {
      if (!token) continue
      if (/^\s/.test(token)) opens = true
      else {
        // Several words under one time are sung evenly: nothing says otherwise.
        const from = start + ((till - start) * at) / length
        spans.push({ text: token, start: from, end: start + ((till - start) * (at + token.length)) / length, opens })
        opens = false
      }
      at += token.length
    }
  })
  const words: { parts: LyricSyllable[]; joined: boolean }[] = []
  for (const { opens: fresh, ...part } of spans) {
    const last = words.at(-1)
    const before = last?.parts.at(-1)?.text ?? ""
    const unspaced = UNSPACED.test(part.text[0]!) || UNSPACED.test(before.slice(-1))
    if (!last || fresh) words.push({ parts: [part], joined: false })
    else if (unspaced && !CLOSING.test(part.text)) {
      last.joined = true
      words.push({ parts: [part], joined: false })
    } else last.parts.push(part)
  }
  return words.map(({ parts, joined }) => ({
    text: parts.map((part) => part.text).join(""),
    start: parts[0]!.start,
    end: parts.at(-1)!.end,
    ...(joined ? { joined } : {}),
    ...(parts.length > 1 ? { syllables: parts } : {}),
  }))
}

/** Text with times in it, split into words; `words` is left out when there are none. */
function timedText(raw: string, shift: number, start?: number): { text: string; time?: number; end?: number; words?: LyricWord[] } {
  const parts = raw.split(new RegExp(INSIDE.source, "g"))
  const clean = parts.filter((_, i) => i % 3 === 0).join("").replace(/\s+/g, " ").trim()
  if (parts.length === 1) return { text: clean }
  const pieces: LyricPiece[] = []
  if (parts[0]!.trim() && start !== undefined) pieces.push({ text: parts[0]!, start })
  for (let i = 1; i < parts.length; i += 3) {
    const at = Math.max(0, secondsOf(parts[i]!, parts[i + 1]!) + shift)
    // A clock does not run back inside a line; a stamp that does is a slip.
    pieces.push({ text: parts[i + 2]!, start: Math.max(at, pieces.at(-1)?.start ?? 0) })
  }
  const last = pieces.at(-1)!
  const end = last.text.trim() ? undefined : last.start
  const words = wordsOf(end === undefined ? pieces : pieces.slice(0, -1), end)
  return { text: clean, time: pieces[0]!.start, ...(end === undefined ? {} : { end }), ...(words.length ? { words } : {}) }
}

/** Whether a text is TTML, which `parseTtml` reads, and not LRC or plain words. */
export const isTtml = (source: unknown): source is string => typeof source === "string" && /^\uFEFF?\s*(?:<\?xml|<!--|<tt[\s>:])/.test(source)

/** Lyrics as lines: text with times is split and sorted by them, plain text keeps its lines without times. TTML gives none here: see `parseTtml`. */
export function parseLyrics(source: string | readonly LyricLine[] | undefined): readonly LyricLine[] {
  if (!source) return []
  if (typeof source !== "string") return source
  if (isTtml(source)) return []
  const shift = -Number(source.match(/\[offset:\s*([+-]?\d{1,7})\s*\]/i)?.[1] ?? 0) / 1000
  const timed: (LyricLine & { time: number })[] = []
  const plain: LyricLine[] = []
  /** The lines the last row of text made, which a backing row belongs to. */
  let latest: (LyricLine & { time: number })[] = []
  for (const raw of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const behind = raw.match(BACKING)
    if (behind) {
      for (const line of latest) {
        const backing = timedText(behind[1]!, shift + line.time - latest[0]!.time, line.time)
        if (backing.text) line.backing = [...(line.backing ?? []), backing satisfies LyricBacking]
      }
      continue
    }
    if (/^\s*\[[a-z#]+:.*\]\s*$/i.test(raw)) continue
    const times: number[] = []
    let rest = raw
    for (let stamp = rest.match(OPENING); stamp; stamp = rest.match(OPENING)) {
      times.push(Math.max(0, secondsOf(stamp[1]!, stamp[2]!) + shift))
      rest = rest.slice(stamp[0].length)
    }
    if (!times.length) {
      plain.push({ text: raw.replace(STAMP, "").trim() })
      continue
    }
    const voice = rest.match(VOICE)
    if (voice) rest = rest.slice(voice[0].length)
    latest = times.map((time) => ({ ...timedText(rest, shift + time - times[0]!, time), time, ...(voice ? { voice: voice[1]!.toLowerCase() } : {}) }))
    timed.push(...latest)
  }
  if (timed.length) return timed.sort((a, b) => a.time - b.time)
  while (plain.length && !plain[0]!.text) plain.shift()
  while (plain.length && !plain[plain.length - 1]!.text) plain.pop()
  return plain
}
