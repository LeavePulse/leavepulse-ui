import { reactive } from "vue"
import { LpWaveform } from "../../../../src"
import type { EntryDef } from "../shared"

/* A made-up conversation: loudness bytes, ten a second, with words and pauses. */
function speech(seconds: number, seed: number, talk: [number, number][]): Uint8Array {
  const out = new Uint8Array(seconds * 10)
  let x = seed
  const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280)
  for (const [from, to] of talk) for (let i = from * 10; i < to * 10; i++) out[i] = rnd() < 0.15 ? 20 : 120 + Math.round(rnd() * 130)
  return out
}

export default {
  name: "Waveform",
  description:
    "A sound as bars, as a voice message shows it: loud moments tall, silence a flat line, the played part in colour and the rest muted. Rows on one `timeline` show who spoke when.\n\n- `levels`: one loudness byte (0–255) per `stepMs`, as a Uint8Array, an array or base64. `audioLevels(file, { stepMs })` makes them in the browser for short clips; `decodeLevels(base64)` reads a server's.\n- Bars fit the width and each is the loudest of its steps, so a short word never averages away.\n- `offset` and `duration` (seconds) place a track on the shared `timeline`, so rows line up.\n- `v-model:progress` colours what is played; a press or drag seeks (`seek`). A slider to the keyboard: ← → 5 s, PageUp/Down 30 s, Home/End, read as \"0:12 of 0:50\". Hovering shows the time.\n- `muted` dims a row, `loading` shows a skeleton, `tone` colours it.",
  components: { LpWaveform },
  state: () =>
    reactive({
      time: 7,
      alice: speech(20, 3, [[0, 4], [9, 13], [17, 20]]),
      bob: speech(14, 7, [[1, 5], [8, 11]]),
    }),
  template: `<div class="flex w-full max-w-xl flex-col gap-3 pt-6">
  <div class="flex items-center gap-3"><span class="w-12 text-xs text-muted">Alice</span><LpWaveform v-model:progress="time" :levels="alice" :timeline="20" aria-label="Alice" /></div>
  <div class="flex items-center gap-3"><span class="w-12 text-xs text-muted">Bob</span><LpWaveform v-model:progress="time" :levels="bob" :offset="4" :timeline="20" tone="success" aria-label="Bob" /></div>
  <div class="flex items-center gap-3"><span class="w-12 text-xs text-muted">Carol</span><LpWaveform v-model:progress="time" :levels="bob" :offset="2" :timeline="20" tone="warning" muted aria-label="Carol (muted)" /></div>
  <p class="text-xs text-muted">At {{ time.toFixed(1) }} s · Carol's row is muted</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2"><LpWaveform :levels="[0,0,180,220,90,0,0,0,200,240,160,30,0,0,0,0,120,210,250,180,60,0,0,0]" :step-ms="500" :progress="5" :interactive="false" /><LpWaveform :levels="[0,0,0,0,0,0,140,200,230,190,0,0,0,0,0,0,0,0,0,0,170,220,110,0]" :step-ms="500" :progress="5" :interactive="false" tone="success" /></div>`,
} satisfies EntryDef
