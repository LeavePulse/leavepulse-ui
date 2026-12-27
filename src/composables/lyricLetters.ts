import { graphemes } from "../components/scramble"
import type { LyricWord } from "./lyrics"

/*
 * Where the letters of a word stand, measured from the text as the browser
 * set it. The word itself is never cut into elements: its kerning, ligatures
 * and joined letters stay as they are, and what moves by letter is drawn over
 * it at the places measured here.
 */

/** Scripts whose letters stand apart, so one may move without its neighbours. Arabic, Devanagari and the like do not. */
const APART = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hebrew}\p{Script=Armenian}\p{Script=Georgian}\p{N}\p{P}\p{M}]+$/u

/** Sung for at least this long, a word is held rather than said. */
const HELD_SECONDS = 1

/** How strongly a word is held, 0 (said) to 1: a second starts it, two and a half are the most. */
export function holdOf(word: LyricWord): number {
  const longest = Math.max(...(word.syllables ?? [word]).map((part) => part.end - part.start))
  if (longest < HELD_SECONDS || !APART.test(word.text)) return 0
  // A long word takes a second to say without being held.
  if ((word.end - word.start) / graphemes(word.text).length < 0.14) return 0
  return Math.min(1, 0.45 + (longest - HELD_SECONDS) / 2.7)
}

export interface LetterPlace {
  text: string
  /** Edges as shares of the word's width, from where the line starts. */
  from: number
  to: number
  /** Physical left edge, a share of the word's width. */
  left: number
}

/** The letters of the text in `node`, or none when it stands on more than one line. */
export function lettersOf(node: Text, box: DOMRect, rtl: boolean): LetterPlace[] {
  const range = node.ownerDocument.createRange()
  const places: LetterPlace[] = []
  let at = 0
  let top: number | undefined
  for (const text of graphemes(node.data)) {
    range.setStart(node, at)
    range.setEnd(node, (at += text.length))
    const rect = range.getBoundingClientRect()
    top ??= rect.top
    if (Math.abs(rect.top - top) > rect.height / 2) return []
    const left = (rect.left - box.left) / box.width
    const right = (rect.right - box.left) / box.width
    places.push({ text, left, from: rtl ? 1 - right : left, to: rtl ? 1 - left : right })
  }
  return places
}

/** The share of the word's width each syllable takes. */
export function sharesOf(word: LyricWord, node: Text): number[] | undefined {
  if (!word.syllables) return undefined
  const range = node.ownerDocument.createRange()
  let at = 0
  const widths = word.syllables.map((part) => {
    range.setStart(node, at)
    range.setEnd(node, Math.min(node.length, (at += part.text.length)))
    return range.getBoundingClientRect().width
  })
  const all = widths.reduce((sum, width) => sum + width, 0)
  return all ? widths.map((width) => width / all) : undefined
}
