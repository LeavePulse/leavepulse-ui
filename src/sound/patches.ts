/*
 * The kit's interface sounds, as data. Nothing is recorded: every sound is a
 * few short voices that the engine synthesises on the spot, so the whole set
 * weighs a few kilobytes and a pack is a recipe, not a folder of files.
 *
 * How the set is built, after the guidance of the platforms (Windows' sound
 * guide, Material) and of the open UI sound systems (Tiks, UI SFX, audx):
 *
 * - One grammar, many voices. What a sound says is fixed for every pack:
 *   up is good and on (toggle-on rises, success climbs a chord), down is off
 *   and wrong (toggle-off and error fall), a warning repeats one note, a
 *   notification is an open interval. A pack only chooses the instrument that
 *   says it, so switching packs never changes what a sound means.
 * - Every note of a pack comes from one major pentatonic scale on the pack's
 *   root, so any two sounds that overlap are in tune with each other and the
 *   set reads as a family rather than a collection.
 * - Pitches sit roughly in 400 Hz to 2 kHz (low enough not to pierce, high
 *   enough to sit above speech and music), attacks are soft enough not to
 *   click, tails fade exponentially, and a little room puts air around them.
 * - The more often a sound plays, the quieter it is (`ROLE_LEVEL`): a tick is
 *   barely there, an error is the loudest but not by much.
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
  | "done"
  | "drop"
  | "remove"
  | "info"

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
  "done",
  "drop",
  "remove",
  "info",
]

/** One voice of a sound. Times are in milliseconds from the sound's start. */
export interface Voice {
  wave: OscillatorType | "noise"
  /** Hz; a pair glides from the first to the second (over `glide` ms, else the whole voice). Ignored for noise. */
  freq?: number | readonly [number, number]
  glide?: number
  /** Overtones 2, 3, … as fractions of the fundamental: body for a sine. */
  harmonics?: readonly number[]
  /** Frequency modulation: a bell's shimmer, dying away over `decay` ms. */
  fm?: { ratio: number; index: number; decay?: number }
  /** When the voice starts. */
  at?: number
  /** How long it sounds, release included. */
  dur: number
  /** Peak level, 0–1, before the role level and the master volume. */
  gain: number
  /** Rise to the peak, ms. Under ~4 ms it clicks. */
  attack?: number
  /** A filter over the voice; a pair of frequencies sweeps. Noise needs one to have a colour. */
  filter?: { type: BiquadFilterType; freq: number | readonly [number, number]; q?: number }
  /** -1 (left) to 1 (right). */
  pan?: number
}

export type Patch = readonly Voice[]

/** The sets of sounds a theme or a look can pick. */
export type SoundPack = "soft" | "glass" | "wood" | "minimal" | "retro"

export const SOUND_PACK_NAMES: readonly SoundPack[] = ["soft", "glass", "wood", "minimal", "retro"]

/** How loud each kind of sound is relative to the others: frequent ones quiet, important ones a little louder. */
export const ROLE_LEVEL: Readonly<Record<SoundName, number>> = {
  tick: 0.35,
  tap: 0.45,
  drop: 0.5,
  info: 0.5,
  remove: 0.55,
  done: 0.6,
  open: 0.45,
  close: 0.4,
  "toggle-on": 0.6,
  "toggle-off": 0.55,
  pop: 0.6,
  send: 0.65,
  confirm: 0.75,
  notify: 0.8,
  success: 0.85,
  warning: 0.85,
  error: 0.9,
}

/** A note the instrument plays: where, how long, how loud, and how hard it is struck (0 soft – 1 firm). */
interface Note {
  freq: number | readonly [number, number]
  at?: number
  dur: number
  gain: number
  strike?: number
  glide?: number
  pan?: number
}

/** A pack: an instrument, the root its scale stands on, a pace and the space around it. */
interface PackRecipe {
  /** What the pack sounds like, for a settings list. */
  description: string
  /** Root of the major pentatonic scale, Hz. */
  root: number
  /** Stretches every duration and gap: under 1 is snappier, over 1 rings longer. */
  pace: number
  /** How much room the sounds sit in, 0–1. */
  room: number
  /** The bus lowpass, Hz: lower is warmer. */
  brightness: number
  /** The voices one note becomes. */
  play: (note: Note) => Voice[]
  /** Air moving, for send/open/close: noise swept through a band. */
  breath: (from: number, to: number, at: number, dur: number, gain: number) => Voice[]
}

const PENTATONIC = [0, 2, 4, 7, 9]
/** The scale's step `degree` above (or below, when negative) the root, in Hz. */
function step(root: number, degree: number): number {
  const octave = Math.floor(degree / PENTATONIC.length)
  const index = ((degree % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length
  return root * 2 ** (octave + PENTATONIC[index]! / 12)
}

const breathOf =
  (q: number, level: number) =>
  (from: number, to: number, at: number, dur: number, gain: number): Voice[] => [
    { wave: "noise", at, dur, gain: gain * level, attack: dur * 0.35, filter: { type: "bandpass", freq: [from, to], q } },
  ]

const RECIPES: Readonly<Record<SoundPack, PackRecipe>> = {
  // A sine with a little body: warm, rounded, the default.
  soft: {
    description: "Warm, rounded tones. Meant to be heard a hundred times a day.",
    root: 587.33, // D5
    pace: 1,
    room: 0.16,
    brightness: 3600,
    play: (n) => [
      {
        wave: "sine",
        harmonics: [0.14, 0.05],
        freq: n.freq,
        glide: n.glide,
        at: n.at,
        dur: n.dur,
        gain: n.gain,
        attack: 14 - 8 * (n.strike ?? 0.3),
        pan: n.pan,
      },
    ],
    breath: breathOf(0.8, 0.55),
  },
  // FM bells: bright, airy, ringing a little longer.
  glass: {
    description: "Small glass bells: airy and bright, ringing a little longer.",
    // E5, not A5: on A5 the high notes (tick, notify) sat above 2 kHz and their partial near 7 kHz pierced.
    root: 659.25, // E5
    pace: 1.05,
    room: 0.26,
    brightness: 5500,
    play: (n) => [
      {
        wave: "sine",
        freq: n.freq,
        glide: n.glide,
        at: n.at,
        dur: n.dur * 1.4,
        gain: n.gain * 0.8,
        attack: 3,
        fm: { ratio: 3.5, index: 0.6 + 0.8 * (n.strike ?? 0.3), decay: 70 },
        pan: n.pan,
      },
      // The partial a struck glass carries, fading first; left out on high notes, where it would whistle.
      ...((Array.isArray(n.freq) ? n.freq[0] : (n.freq as number)) < 1500
        ? [{ wave: "sine" as const, freq: Array.isArray(n.freq) ? ([n.freq[0] * 2.76, n.freq[1] * 2.76] as const) : (n.freq as number) * 2.76, at: n.at, dur: n.dur * 0.6, gain: n.gain * 0.1, attack: 3 }]
        : []),
    ],
    breath: breathOf(1.4, 0.4),
  },
  // A marimba: a soft mallet on wood, short and dry.
  wood: {
    description: "A soft mallet on wood: short, dry and organic.",
    root: 392, // G4
    pace: 0.85,
    room: 0.08,
    brightness: 4200,
    play: (n) => {
      const f = Array.isArray(n.freq) ? n.freq[0] : (n.freq as number)
      return [
        { wave: "sine", freq: n.freq, glide: n.glide, at: n.at, dur: n.dur * 0.9, gain: n.gain, attack: 2, pan: n.pan },
        // The bar's fourth partial, gone in a breath: what makes it wood.
        { wave: "sine", freq: f * 3.9, at: n.at, dur: 35, gain: n.gain * 0.16, attack: 1 },
        // The mallet touching.
        { wave: "noise", at: n.at, dur: 10, gain: n.gain * 0.14 * (0.5 + (n.strike ?? 0.3)), attack: 1, filter: { type: "bandpass", freq: f * 2.5, q: 3 } },
      ]
    },
    breath: breathOf(0.7, 0.45),
  },
  // Single short blips, nearly not there: for tools in constant use.
  minimal: {
    description: "Short, quiet blips, nearly not there. For tools in constant use.",
    root: 659.25, // E5
    pace: 0.6,
    room: 0,
    brightness: 2600,
    play: (n) => [{ wave: "sine", freq: n.freq, glide: n.glide, at: n.at, dur: Math.min(n.dur, 90), gain: n.gain * 0.7, attack: 5, pan: n.pan }],
    breath: breathOf(1, 0.3),
  },
  // Square waves, filtered so they chirp rather than buzz: the pixel look's.
  retro: {
    description: "8-bit chirps, filtered so they never buzz. The pixel look's.",
    root: 523.25, // C5
    pace: 0.8,
    room: 0.04,
    brightness: 3000,
    play: (n) => [
      {
        wave: "square",
        freq: n.freq,
        glide: n.glide,
        at: n.at,
        dur: n.dur,
        gain: n.gain * 0.32,
        attack: 3,
        filter: { type: "lowpass", freq: 1900, q: 0.4 },
        pan: n.pan,
      },
    ],
    breath: (from, to, at, dur, gain) => [
      { wave: "square", freq: [from / 4, to / 4], at, dur, gain: gain * 0.2, attack: 3, filter: { type: "lowpass", freq: 1600 } },
    ],
  },
}

/* The grammar: what every sound says, in scale degrees and beats. One table for all packs. */
function grammar(r: PackRecipe): Record<SoundName, Patch> {
  const p = (degree: number) => step(r.root, degree)
  const t = (ms: number) => ms * r.pace
  const play = (notes: Note[]) => notes.flatMap((n) => r.play({ ...n, at: n.at === undefined ? undefined : t(n.at), dur: t(n.dur) }))
  return {
    // A single soft touch.
    tap: play([{ freq: p(2), dur: 70, gain: 0.7, strike: 0.5 }]),
    // Smaller and higher still: a detent passing.
    tick: play([{ freq: p(7), dur: 35, gain: 0.5, strike: 0.6 }]),
    // Two steps up / down: on and off are each other's mirror.
    "toggle-on": play([
      { freq: p(1), dur: 80, gain: 0.7 },
      { freq: p(3), at: 55, dur: 120, gain: 0.8 },
    ]),
    "toggle-off": play([
      { freq: p(3), dur: 80, gain: 0.7 },
      { freq: p(1), at: 55, dur: 120, gain: 0.7 },
    ]),
    // A bubble: a quick lift in pitch.
    pop: play([{ freq: [p(1), p(5)], glide: 45, dur: 110, gain: 0.8, strike: 0.6 }]),
    // Something arriving: a soft swell and a note above it; leaving is the mirror.
    open: [...r.breath(500, 1800, 0, t(170), 0.5), ...play([{ freq: p(4), at: 70, dur: 150, gain: 0.45, strike: 0 }])],
    close: [...r.breath(1600, 450, 0, t(150), 0.45), ...play([{ freq: p(2), at: 40, dur: 120, gain: 0.4, strike: 0 }])],
    // Off it goes: air rising, and a small note leaving with it.
    send: [...r.breath(600, 2600, 0, t(200), 0.7), ...play([{ freq: [p(3), p(5)], glide: 120, at: 60, dur: 160, gain: 0.5 }])],
    // An open interval: a fourth, unresolved, asking to be looked at.
    notify: play([
      { freq: p(5), dur: 200, gain: 0.75, pan: -0.15 },
      { freq: p(8), at: 120, dur: 320, gain: 0.7, pan: 0.15 },
    ]),
    // Locked in: a firm note and its octave.
    confirm: play([
      { freq: p(0), dur: 110, gain: 0.8, strike: 0.8 },
      { freq: p(5), at: 70, dur: 260, gain: 0.75, strike: 0.6 },
    ]),
    // Up the major chord: done, and done well.
    success: play([
      { freq: p(0), dur: 160, gain: 0.7, pan: -0.2 },
      { freq: p(2), at: 85, dur: 180, gain: 0.7 },
      { freq: p(5), at: 170, dur: 360, gain: 0.8, pan: 0.2 },
    ]),
    // The same note twice: look, look.
    warning: play([
      { freq: p(3), dur: 120, gain: 0.8, strike: 0.6 },
      { freq: p(3), at: 170, dur: 170, gain: 0.75, strike: 0.6 },
    ]),
    // Finished, quietly, in place (a save, a refresh, a copy): one short rising note, lighter than success.
    done: play([{ freq: [p(2), p(4)], glide: 60, dur: 140, gain: 0.6, strike: 0.4 }]),
    // Set down: a low, short note, as a thing landing in its place.
    drop: play([{ freq: p(-2), dur: 90, gain: 0.75, strike: 0.7 }]),
    // Taken away: air falling and a low note going with it, distinct from close.
    remove: [...r.breath(1400, 420, 0, t(160), 0.45), ...play([{ freq: [p(1), p(-2)], glide: 120, at: 30, dur: 150, gain: 0.5, strike: 0.3 }])],
    // Something to know, not to act on: one soft note, quieter than notify.
    info: play([{ freq: p(4), dur: 180, gain: 0.55, strike: 0.2 }]),
    // Down, and a little sour: two notes falling, the second a touch flat against the first.
    error: play([
      { freq: p(2), dur: 150, gain: 0.85, strike: 0.6 },
      { freq: p(-1) * 0.985, at: 120, dur: 280, gain: 0.85, strike: 0.6 },
    ]),
  }
}

/** Every pack's sounds, built from its recipe and the shared grammar. */
export const SOUND_PACKS: Readonly<Record<SoundPack, Record<SoundName, Patch>>> = Object.fromEntries(
  SOUND_PACK_NAMES.map((name) => [name, grammar(RECIPES[name])]),
) as Record<SoundPack, Record<SoundName, Patch>>

/** What a pack sounds like, for a settings list. */
export const SOUND_PACK_DESCRIPTIONS: Readonly<Record<SoundPack, string>> = Object.fromEntries(
  SOUND_PACK_NAMES.map((name) => [name, RECIPES[name].description]),
) as Record<SoundPack, string>

/** One sound of one pack, with what the engine needs to place it: its level and the pack's space. */
export interface PackSound {
  patch: Patch
  level: number
  room: number
  brightness: number
}

export function packSound(pack: SoundPack, name: SoundName): PackSound {
  const recipe = RECIPES[pack] ?? RECIPES.soft
  return { patch: SOUND_PACKS[pack]?.[name] ?? SOUND_PACKS.soft[name], level: ROLE_LEVEL[name], room: recipe.room, brightness: recipe.brightness }
}

/** How long a patch lasts, release included, in ms. */
export function patchLength(patch: Patch): number {
  return Math.max(0, ...patch.map((v) => (v.at ?? 0) + v.dur))
}
