/*
 * Invented words set to the preview's tunes. A line is written the way it is
 * sung: `-` cuts a word into syllables, `~3` holds the piece for three steps
 * (half beats) instead of one. What comes out is ordinary LRC with word times.
 */
const stamp = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${(seconds % 60).toFixed(2).padStart(5, "0")}`

function timed(words: string, start: number, step: number): string {
  let at = start
  let out = ""
  for (const piece of words.split(/(?<=[\s-])/)) {
    const [, text, hold, gap] = piece.match(/^([^~\s-]*)(?:~([\d.]+))?([\s-]?)$/)!
    out += `<${stamp(at)}>${text}${gap === " " ? " " : ""}`
    at += step * Number(hold ?? 1)
  }
  return `${out}<${stamp(at)}>`
}

/** `[beat, words, voice or "bg"]` rows as LRC. */
export function sing(bpm: number, rows: readonly (readonly [beat: number, words: string, voice?: string])[]): string {
  const beat = 60 / bpm
  return rows
    .map(([at, words, voice]) => {
      const start = at * beat
      if (voice === "bg") return `[bg: ${timed(words, start, beat / 2)}]`
      return `[${stamp(start)}]${voice ? `${voice}: ` : ""}${words && timed(words, start, beat / 2)}`
    })
    .join("\n")
}

/** Harbour Lights: held words and a backing line. */
export const HARBOUR_WORDS = sing(84, [
  [8, "Boats come home be-fore the rain~4"],
  [14.5, "be-fore the rain~3", "bg"],
  [16, "Ropes go qui-et on the stone~4"],
  [24, "Some-one left a win-dow lit~4"],
  [32, "So the har-bour's not a-lone~5"],
  [38, "not a-lone~4", "bg"],
  [48, "Count the lamps~2 a-long the bay~4"],
  [56, "One for ev-ery name we know~4"],
  [62, "ev-ery name~3", "bg"],
  [64, "If the tide should lose its way~4"],
  [72, "Leave the small-est one to glow~6"],
  [88, "Mor-ning folds the fog a-way~4"],
  [96, "Cof-fee, gulls and yes-ter-day~4"],
  [104, "Ev-ery-thing we meant to say~4"],
])

/** Kettle Song: two voices, sometimes at once. */
export const KETTLE_WORDS = sing(120, [
  [4, "Is the ket-tle on the stove?~3", "v1"],
  [12, "On since half past sev-en~3", "v2"],
  [20, "Then what's tak-ing it so long?~4", "v1"],
  [24, "Wat-er has its own~2 clock~3", "v2"],
  [32, "Sing it to a boil~6", "v1"],
  [33, "sing it, sing it to a boil~5", "v2"],
  [44, "Cups are on the win-dow-sill~3", "v1"],
  [52, "One of them is yours~5", "v2"],
])

/** Snow on the Router, as TTML: a translation, the sound in another alphabet and a long wait. */
export const SNOW_WORDS = (() => {
  const beat = 60 / 100
  const rows = [
    [4, "雪が|静かに|降る|夜", "yuki ga shizuka ni furu yoru", "A night when snow falls quietly", "Eine Nacht, in der leise Schnee fällt"],
    [12, "青い|ランプが|まばたく", "aoi ranpu ga mabataku", "The blue lamp blinks", "Die blaue Lampe blinzelt"],
    [28, "誰も|いない|部屋で", "dare mo inai heya de", "In a room with nobody in it", "In einem Zimmer ohne jemanden"],
    [36, "まだ|つながって|いる", "mada tsunagatte iru", "Still connected", "Noch immer verbunden"],
  ] as const
  const lines = rows.map(([at, words, roman, en, de]) => {
    const parts = words.split("|")
    const spans = parts.map((word, i) => `<span begin="${((at + i * 1.5) * beat).toFixed(2)}" end="${((at + (i + 1) * 1.5) * beat).toFixed(2)}">${word}</span>`).join("")
    return `<p begin="${(at * beat).toFixed(2)}" end="${((at + parts.length * 1.5) * beat).toFixed(2)}">${spans}<span ttm:role="x-roman">${roman}</span><span ttm:role="x-translation" xml:lang="en">${en}</span><span ttm:role="x-translation" xml:lang="de">${de}</span></p>`
  })
  return `<tt xmlns="http://www.w3.org/ns/ttml"><body><div>${lines.join("")}</div></body></tt>`
})()
