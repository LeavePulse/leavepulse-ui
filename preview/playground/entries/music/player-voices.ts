import { createAudioPlayer, createMixEngine, LpPlayerControls, LpPlayerSeek, LpPlayerVoices, type PlayerPart, type PlayerVoiceLevels } from "../../../../src"
import type { EntryDef } from "../shared"

const LENGTH = 184
/** Speech as it looks: a phrase, a breath, a phrase. */
function speech(seed: number, seconds: number, talk: number): Uint8Array {
  let at = seed
  let on = false
  let left = 0
  const dice = () => (at = (at * 9301 + 49297) % 233280) / 233280
  return Uint8Array.from({ length: seconds * 10 }, () => {
    if (left-- <= 0) {
      on = dice() < talk
      left = 8 + dice() * 45
    }
    return on ? 90 + dice() * 150 : dice() * 10
  })
}
const PEOPLE: PlayerPart[] = [
  { id: "mira", title: "Mira", duration: LENGTH },
  { id: "alexander", title: "Alexander Whitfield-Montgomery", offset: 22, duration: 140 },
  { id: "teo", title: "Teo", offset: 40, duration: 144, spans: [{ start: 40, end: 118 }, { start: 131, end: LENGTH }] },
  { id: "june", title: "June", offset: 96, duration: 60 },
]
/** A silent file, made on the first press. */
let silence = ""
function quiet(): string {
  if (silence) return silence
  const count = LENGTH * 8000
  const file = new DataView(new ArrayBuffer(44 + count))
  const write = (at: number, words: string) => [...words].forEach((letter, i) => file.setUint8(at + i, letter.charCodeAt(0)))
  write(0, "RIFF")
  file.setUint32(4, 36 + count, true)
  write(8, "WAVEfmt ")
  file.setUint32(16, 16, true)
  file.setUint16(20, 1, true)
  file.setUint16(22, 1, true)
  file.setUint32(24, 8000, true)
  file.setUint32(28, 8000, true)
  file.setUint16(32, 1, true)
  file.setUint16(34, 8, true)
  write(36, "data")
  file.setUint32(40, count, true)
  new Uint8Array(file.buffer, 44).fill(128)
  return (silence = URL.createObjectURL(new Blob([file.buffer], { type: "audio/wav" })))
}

export default {
  name: "Player voices",
  description:
    "The voices of a recording made one file a person: one row each on one timeline, played together by `createMixEngine`. Exact enough for voices, not for the stems of music.\n\n- Mute anyone, or listen to one alone. A voice that is waited for or did not open says so without moving the rows; one that did not open can be loaded again.\n- A press along any voice seeks; from the keyboard the seek bar does, so put `LpPlayerSeek` beside it.\n- `levels` by the part's id draw the waves, null while they load. Without them a plain band shows where the voice is; a part's `spans` show when a person was there.\n- `name` and `actions` are slots. By its own width the wave stands beside the name or under it.",
  components: { LpPlayerVoices, LpPlayerControls, LpPlayerSeek },
  state: () => {
    const mix = createMixEngine({ resolve: quiet })
    const player = createAudioPlayer({ engine: mix.engine, remember: false, mediaSession: false, preload: "none" })
    player.load([{ id: "call", title: "Weekly call", duration: LENGTH, parts: PEOPLE }], 0, 78)
    mix.setMuted("alexander", true)
    const levels: Record<string, PlayerVoiceLevels> = { mira: speech(7, LENGTH, 0.45), alexander: speech(41, 140, 0.4), teo: speech(91, 144, 0.5).map((level, i) => (i > 780 && i < 910 ? 0 : level)) }
    return { mix, player, levels }
  },
  template: `<div class="@container flex w-full max-w-3xl flex-col gap-3">
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
    <LpPlayerControls :player="player" :items="['back', 'play', 'forward']" />
    <LpPlayerSeek :player="player" class="min-w-0 flex-1 @max-lg:order-first @max-lg:basis-full" />
    <LpPlayerControls :player="player" :items="['volume', 'rate']" class="@max-lg:ms-auto" />
  </div>
  <LpPlayerVoices :mix="mix" :player="player" :levels="levels" />
</div>`,
  thumb: `<LpPlayerVoices class="w-72" :mix="mix" :player="player" :levels="levels" />`,
} satisfies EntryDef
