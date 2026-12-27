import { matchesCombo } from "./useHotkeys"

/*
 * The keys that mean the same in every player of the kit: LpVideoPlayer adds
 * its captions and speed, the music player its queue. Letters go by their
 * place, so K plays on a Cyrillic layout too.
 */
export type MediaKey = "toggle" | "back" | "forward" | "rewind" | "skip" | "volumeUp" | "volumeDown" | "mute" | "full" | "jump"

/** `jump` is the ten digits, each a tenth of the way. */
export const MEDIA_KEYS = {
  toggle: ["Space", "K"],
  back: "Left",
  forward: "Right",
  rewind: "J",
  skip: "L",
  volumeUp: "Up",
  volumeDown: "Down",
  mute: "M",
  full: "F",
  jump: "0-9",
} as const satisfies Record<MediaKey, string | readonly string[]>

/** The action a key is for, by a table of them; `jump` comes with its tenth. */
export function pressedKey<Name extends string>(event: KeyboardEvent, keys: Readonly<Record<Name, string | readonly string[]>>): { name: Name; tenth: number } | null {
  for (const name in keys) {
    if (keys[name] === "0-9") {
      for (let tenth = 0; tenth < 10; tenth++) if (matchesCombo(event, String(tenth))) return { name, tenth }
    } else if (matchesCombo(event, keys[name])) return { name, tenth: 0 }
  }
  return null
}
