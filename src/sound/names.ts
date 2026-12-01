/*
 * The names of the kit's sounds and packs, and how loud each kind is: the
 * small part of the sound system every component needs. The synthesiser and
 * the recipes (engine.ts, patches.ts) load only when a sound is first played,
 * so an app that never turns sound on never downloads them.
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
  | "swell"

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
  "swell",
]

/** The sets of sounds a theme or a look can pick. */
export type SoundPack = "soft" | "glass" | "wood" | "minimal" | "retro"

export const SOUND_PACK_NAMES: readonly SoundPack[] = ["soft", "glass", "wood", "minimal", "retro"]

/** How loud each kind of sound is relative to the others: frequent ones quiet, important ones a little louder. */
export const ROLE_LEVEL: Readonly<Record<SoundName, number>> = {
  tick: 0.35,
  tap: 0.45,
  drop: 0.5,
  info: 0.5,
  swell: 0.32,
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
