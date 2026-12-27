/*
 * A record made for the preview: the tunes are written out below and rendered
 * to WAV in the browser, the covers are drawn as SVG, the names are invented.
 * Nothing here is anyone's music.
 */
import { reactive } from "vue"
import type { PlayerTrack } from "../../../src"

const RATE = 16000
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

interface Tune {
  root: number
  bpm: number
  chords: number[][]
  melody: number[]
  bars: number
}

/** A soft pluck: a few harmonics, quick attack, long fall. */
function pluck(out: Float32Array, start: number, note: number, seconds: number, gain: number) {
  const from = Math.floor(start * RATE)
  const count = Math.min(out.length - from, Math.floor(seconds * RATE))
  const step = (2 * Math.PI * hz(note)) / RATE
  for (let i = 0; i < count; i++) {
    const t = i / RATE
    const envelope = Math.min(1, t / 0.012) * Math.exp((-3.2 * t) / seconds) * Math.min(1, (count - i) / 400)
    out[from + i]! += gain * envelope * (Math.sin(step * i) + 0.35 * Math.sin(2 * step * i) + 0.12 * Math.sin(3 * step * i))
  }
}

function wav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, "RIFF")
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, "WAVEfmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, "data")
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((value, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32000, true))
  return new Blob([view.buffer], { type: "audio/wav" })
}

function render({ root, bpm, chords, melody, bars }: Tune): Blob {
  const beat = 60 / bpm
  const out = new Float32Array(Math.floor(bars * 4 * beat * RATE))
  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar % chords.length]!
    const at = bar * 4 * beat
    pluck(out, at, root - 12 + chord[0]!, beat * 4, 0.2)
    chord.forEach((note, i) => pluck(out, at + i * 0.03, root + note, beat * 3.5, 0.09))
    for (let step = 0; step < 8; step++) {
      const note = melody[(bar * 8 + step) % melody.length]!
      if (note >= 0) pluck(out, at + step * (beat / 2), root + 12 + note, beat * 1.4, 0.13)
    }
  }
  return wav(out)
}

const seconds = (tune: Tune) => (tune.bars * 4 * 60) / tune.bpm
const CALM = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]]
const DARK = [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]]
const TUNES: Record<string, Tune> = {
  harbour: { root: 60, bpm: 84, chords: CALM, melody: [7, -1, 9, 12, -1, 9, 7, -1, 4, -1, 7, 9, -1, 7, 4, 2], bars: 28 },
  paper: { root: 57, bpm: 96, chords: DARK, melody: [0, 3, 7, -1, 10, 7, 3, -1, 8, -1, 7, 3, 5, -1, 3, 2], bars: 24 },
  tram: { root: 62, bpm: 108, chords: CALM, melody: [0, -1, 4, 7, 9, 7, 4, -1], bars: 30 },
  snow: { root: 55, bpm: 66, chords: DARK, melody: [12, -1, -1, 10, 7, -1, -1, 3, 5, -1, -1, 7, 3, -1, -1, 2], bars: 18 },
  kettle: { root: 64, bpm: 120, chords: CALM, melody: [7, 7, 9, 7, 12, -1, 9, 7, 4, 4, 7, 4, 2, -1, 0, -1], bars: 32 },
}

const flat = (background: string, shapes: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${background}"/>${shapes}</svg>`)}`
const HARBOUR = flat("#1f4e5f", '<circle cx="270" cy="140" r="62" fill="#f2c14e"/><path d="M0 250h400v150H0z" fill="#163a47"/><path d="M90 250l60-120v120zM160 250V110l80 140z" fill="#f4ede0"/><path d="M70 262h200l-30 42H104z" fill="#d1495b"/>')
const PAPER = flat("#e9dcc3", '<path d="M60 90h170v220H60z" fill="#c8553d"/><path d="M150 60h170v220H150z" fill="#2d3047"/><circle cx="235" cy="170" r="54" fill="#e9dcc3"/>')
const TRAM = flat("#34513f", '<path d="M50 130h300v150H50z" fill="#e8b44c"/><path d="M75 155h60v60H75zM170 155h60v60h-60zM265 155h60v60h-60z" fill="#f6f0e2"/><circle cx="120" cy="292" r="24" fill="#1c2b22"/><circle cx="280" cy="292" r="24" fill="#1c2b22"/><path d="M40 90h320v8H40z" fill="#1c2b22"/>')

/** Invented words, a line every five seconds or so. */
const WORDS = [
  "Boats come home before the rain",
  "Ropes go quiet on the stone",
  "Someone left a window lit",
  "So the harbour's not alone",
  "",
  "Count the lamps along the bay",
  "One for every name we know",
  "If the tide should lose its way",
  "Leave the smallest one to glow",
  "",
  "Morning folds the fog away",
  "Coffee, gulls and yesterday",
  "Everything we meant to say",
  "Waits beside the water",
  "Waits beside the water",
]
const LRC = WORDS.map((words, i) => {
  const at = 4 + i * 4.8
  return `[${String(Math.floor(at / 60)).padStart(2, "0")}:${(at % 60).toFixed(2).padStart(5, "0")}]${words}`
}).join("\n")

const track = (id: string, title: string, artist: string, album: string, cover?: string, more: Partial<PlayerTrack> = {}): PlayerTrack => ({ id, title, artist, album, cover, duration: TUNES[id] ? seconds(TUNES[id]!) : undefined, ...more })

/* Loudness for the wave, drawn like a song's: verses, a louder chorus, a quiet end. */
const levels = (seed: number): number[] => {
  let x = seed
  const next = () => ((x = (x * 9301 + 49297) % 233280) / 233280)
  return Array.from({ length: 400 }, (_, i) => Math.round((0.35 + 0.3 * Math.abs(Math.sin(i / 31)) + 0.35 * next()) * 255 * Math.min(1, i / 12, (400 - i) / 30)))
}

export const EPISODE: PlayerTrack = track("episode", "How the Night Buses Find Their Way Home", "The Night Desk", "Season two", TRAM, {
  duration: 2534,
  chapters: [
    { start: 0, title: "Hello from the depot" },
    { start: 142, title: "One map, eleven drivers" },
    { start: 731, title: "The stop nobody uses" },
    { start: 1290, title: "Why the timetable says 3:07" },
    { start: 1874, title: "Letters" },
    { start: 2410, title: "Next week" },
  ],
})

export const ALBUM: PlayerTrack[] = [
  track("harbour", "Harbour Lights", "Low Tide Choir", "Small Hours", HARBOUR, { lyrics: LRC, levels: levels(3) }),
  track("paper", "Paper Moons over a Very Long Street That Never Quite Reaches the Sea", "Ada Fennel and the Extraordinarily Patient Neighbours", "Cut-outs", PAPER),
  track("tram", "Last Tram", "Oskar Field", "Timetable", TRAM, { lyrics: "Nothing here is timed.\n\nJust words to read\nwhile the tram goes by." }),
  track("snow", "Snow on the Router", "Quiet Machines", "Uptime"),
  track("lost", "Lost Tape", "Quiet Machines", "Uptime", undefined, { unavailable: true, duration: 201 }),
  track("kettle", "Kettle Song", "Low Tide Choir", "Small Hours", HARBOUR),
]
export const RADIO: PlayerTrack = track("radio", "Night Shift Radio", "Until six in the morning", "Radio", undefined, { live: true })

const made = new Map<string, string>()
/** A track's sound, rendered the first time it is asked for. */
export function soundOf(wanted: PlayerTrack): string {
  const tune = TUNES[wanted.id.split("-")[0]!]
  if (!tune) return "/no-such-track.wav"
  const key = wanted.id.split("-")[0]!
  if (!made.has(key)) made.set(key, URL.createObjectURL(render(tune)))
  return made.get(key)!
}

/** The person's likes, the same in the list and in the bar. */
export const liked = reactive(new Set<string>())
export const like = (id?: string) => id && (liked.has(id) ? liked.delete(id) : liked.add(id))
