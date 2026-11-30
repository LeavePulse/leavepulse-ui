/*
 * The kit's interface sounds, as data. Nothing is recorded: every sound is a
 * few short voices (a tone or a burst of noise, an envelope, maybe a filter
 * and a glide) that the engine synthesises on the spot, so the whole set
 * weighs a few hundred bytes and a pack is a table, not a folder of files.
 *
 * Sounds are named for what happened, not for how they sound: a component
 * plays "toggle-on", and the pack decides whether that is a soft blip or an
 * 8-bit chirp. Keep them short (under a quarter second, a success chord
 * aside) and quiet: they confirm, they do not announce.
 */

/** What a sound says happened. */
export type SoundName =
  | "tap"
  | "toggle-on"
  | "toggle-off"
  | "tick"
  | "success"
  | "error"
  | "warning"
  | "notify"
  | "confirm"
  | "send"
  | "pop"
  | "open"
  | "close"

export const SOUND_NAMES: readonly SoundName[] = [
  "tap",
  "toggle-on",
  "toggle-off",
  "tick",
  "success",
  "error",
  "warning",
  "notify",
  "confirm",
  "send",
  "pop",
  "open",
  "close",
]

/** One voice of a sound. Times are in milliseconds from the sound's start. */
export interface Voice {
  wave: OscillatorType | "noise"
  /** Hz; a pair glides from the first to the second over the voice. Ignored for noise. */
  freq?: number | readonly [number, number]
  /** When the voice starts. */
  at?: number
  /** How long it sounds, release included. */
  dur: number
  /** Peak level, 0–1, before the master volume. */
  gain: number
  /** Rise to the peak. */
  attack?: number
  /** A filter over the voice (noise needs one to have a colour). */
  filter?: { type: BiquadFilterType; freq: number; q?: number }
}

export type Patch = readonly Voice[]

/** The sets of sounds a theme or a look can pick. */
export type SoundPack = "soft" | "crisp" | "retro"

/* Notes, so the chords below read as music rather than as numbers. */
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5
const A4 = 440
const F4 = 349.23

/** Rounded sines and triangles: the default, meant to be heard a hundred times a day. */
const soft: Record<SoundName, Patch> = {
  tap: [{ wave: "sine", freq: [520, 440], dur: 50, gain: 0.18, attack: 2 }],
  "toggle-on": [{ wave: "sine", freq: [520, 780], dur: 90, gain: 0.22, attack: 4 }],
  "toggle-off": [{ wave: "sine", freq: [700, 460], dur: 90, gain: 0.2, attack: 4 }],
  tick: [{ wave: "triangle", freq: 1400, dur: 22, gain: 0.08, attack: 1 }],
  success: [
    { wave: "sine", freq: C5, dur: 160, gain: 0.2, attack: 6 },
    { wave: "sine", freq: E5, at: 70, dur: 170, gain: 0.18, attack: 6 },
    { wave: "sine", freq: G5, at: 140, dur: 240, gain: 0.16, attack: 6 },
  ],
  error: [
    { wave: "triangle", freq: [A4, 330], dur: 150, gain: 0.24, attack: 4 },
    { wave: "triangle", freq: [330, 260], at: 120, dur: 200, gain: 0.22, attack: 4 },
  ],
  warning: [
    { wave: "triangle", freq: 620, dur: 110, gain: 0.2, attack: 4 },
    { wave: "triangle", freq: 620, at: 140, dur: 110, gain: 0.18, attack: 4 },
  ],
  notify: [
    { wave: "sine", freq: G5, dur: 120, gain: 0.18, attack: 4 },
    { wave: "sine", freq: C6, at: 90, dur: 200, gain: 0.15, attack: 4 },
  ],
  confirm: [
    { wave: "sine", freq: [440, 880], dur: 140, gain: 0.2, attack: 6 },
    { wave: "sine", freq: C6, at: 110, dur: 200, gain: 0.14, attack: 6 },
  ],
  send: [
    { wave: "noise", dur: 120, gain: 0.12, attack: 10, filter: { type: "bandpass", freq: 2400, q: 1.2 } },
    { wave: "sine", freq: [600, 1100], dur: 110, gain: 0.12, attack: 6 },
  ],
  pop: [{ wave: "sine", freq: [900, 1500], dur: 70, gain: 0.2, attack: 2 }],
  open: [{ wave: "sine", freq: [380, 620], dur: 120, gain: 0.12, attack: 10 }],
  close: [{ wave: "sine", freq: [600, 360], dur: 110, gain: 0.11, attack: 6 }],
}

/** Shorter and brighter: clicks with a bit of noise, for dense tools. */
const crisp: Record<SoundName, Patch> = {
  tap: [{ wave: "noise", dur: 18, gain: 0.25, attack: 1, filter: { type: "highpass", freq: 3200 } }],
  "toggle-on": [
    { wave: "noise", dur: 16, gain: 0.25, attack: 1, filter: { type: "bandpass", freq: 4200, q: 2 } },
    { wave: "triangle", freq: 1320, at: 10, dur: 40, gain: 0.12, attack: 1 },
  ],
  "toggle-off": [
    { wave: "noise", dur: 16, gain: 0.22, attack: 1, filter: { type: "bandpass", freq: 2600, q: 2 } },
    { wave: "triangle", freq: 880, at: 10, dur: 40, gain: 0.1, attack: 1 },
  ],
  tick: [{ wave: "noise", dur: 10, gain: 0.16, attack: 1, filter: { type: "highpass", freq: 5000 } }],
  success: [
    { wave: "triangle", freq: E5, dur: 80, gain: 0.18, attack: 2 },
    { wave: "triangle", freq: C6, at: 60, dur: 140, gain: 0.16, attack: 2 },
  ],
  error: [{ wave: "square", freq: [220, 180], dur: 160, gain: 0.08, attack: 2, filter: { type: "lowpass", freq: 1800 } }],
  warning: [{ wave: "triangle", freq: 880, dur: 70, gain: 0.16, attack: 2 }, { wave: "triangle", freq: 880, at: 100, dur: 70, gain: 0.14, attack: 2 }],
  notify: [{ wave: "triangle", freq: 1320, dur: 60, gain: 0.14, attack: 1 }, { wave: "triangle", freq: 1760, at: 60, dur: 90, gain: 0.12, attack: 1 }],
  confirm: [{ wave: "triangle", freq: [880, 1760], dur: 90, gain: 0.16, attack: 2 }],
  send: [{ wave: "noise", dur: 70, gain: 0.16, attack: 4, filter: { type: "bandpass", freq: 3600, q: 1.5 } }],
  pop: [{ wave: "triangle", freq: [1200, 1900], dur: 40, gain: 0.16, attack: 1 }],
  open: [{ wave: "noise", dur: 60, gain: 0.08, attack: 8, filter: { type: "bandpass", freq: 1800, q: 0.8 } }],
  close: [{ wave: "noise", dur: 50, gain: 0.08, attack: 4, filter: { type: "bandpass", freq: 1200, q: 0.8 } }],
}

/** Square waves in steps: the pixel look's chiptune. */
const retro: Record<SoundName, Patch> = {
  tap: [{ wave: "square", freq: 660, dur: 30, gain: 0.07, attack: 0 }],
  "toggle-on": [
    { wave: "square", freq: 523, dur: 40, gain: 0.08, attack: 0 },
    { wave: "square", freq: 784, at: 40, dur: 50, gain: 0.08, attack: 0 },
  ],
  "toggle-off": [
    { wave: "square", freq: 784, dur: 40, gain: 0.08, attack: 0 },
    { wave: "square", freq: 523, at: 40, dur: 50, gain: 0.08, attack: 0 },
  ],
  tick: [{ wave: "square", freq: 1760, dur: 14, gain: 0.05, attack: 0 }],
  success: [
    { wave: "square", freq: C5, dur: 60, gain: 0.08, attack: 0 },
    { wave: "square", freq: E5, at: 60, dur: 60, gain: 0.08, attack: 0 },
    { wave: "square", freq: G5, at: 120, dur: 60, gain: 0.08, attack: 0 },
    { wave: "square", freq: C6, at: 180, dur: 140, gain: 0.08, attack: 0 },
  ],
  error: [
    { wave: "square", freq: A4, dur: 80, gain: 0.08, attack: 0 },
    { wave: "square", freq: F4, at: 90, dur: 160, gain: 0.08, attack: 0 },
  ],
  warning: [{ wave: "square", freq: 988, dur: 60, gain: 0.07, attack: 0 }, { wave: "square", freq: 988, at: 100, dur: 60, gain: 0.07, attack: 0 }],
  notify: [{ wave: "square", freq: 1319, dur: 50, gain: 0.07, attack: 0 }, { wave: "square", freq: 1568, at: 60, dur: 90, gain: 0.07, attack: 0 }],
  confirm: [{ wave: "square", freq: [660, 1320], dur: 120, gain: 0.08, attack: 0 }],
  send: [{ wave: "square", freq: [440, 1320], dur: 90, gain: 0.07, attack: 0 }],
  pop: [{ wave: "square", freq: 1568, dur: 30, gain: 0.07, attack: 0 }],
  open: [{ wave: "square", freq: [330, 660], dur: 70, gain: 0.06, attack: 0 }],
  close: [{ wave: "square", freq: [660, 330], dur: 70, gain: 0.06, attack: 0 }],
}

export const SOUND_PACKS: Readonly<Record<SoundPack, Record<SoundName, Patch>>> = { soft, crisp, retro }

/** How long a patch lasts, release included, in ms. */
export function patchLength(patch: Patch): number {
  return Math.max(0, ...patch.map((v) => (v.at ?? 0) + v.dur))
}
