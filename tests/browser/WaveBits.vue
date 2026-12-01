<script setup lang="ts">
import { ref } from "vue"
import { audioLevels, LpWaveform } from "../../src"

// 10 s of near silence with one 100 ms shout at 3.0 s (track A), and track B starting at 5 s.
const a = new Uint8Array(100).fill(2)
a[30] = 250
const b = btoa(String.fromCharCode(...new Array(30).fill(200)))
const time = ref(0)
const seeks = ref<number[]>([])

/* A WAV made here: 1 s of a full-scale tone after 1 s of silence, 44.1 kHz mono 16-bit (no resampling in the decode). */
function wav(): ArrayBuffer {
  const rate = 44100
  const n = rate * 2
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ")
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i < rate ? 0 : Math.round(Math.sin(i / 3) * 32000), true)
  return buf
}
const decoded = ref("")
async function decode() {
  const r = await audioLevels(wav(), { stepMs: 500 })
  decoded.value = `${r.durationMs} ${Array.from(r.levels).map((l) => (l > 200 ? "L" : l === 0 ? "0" : "q")).join("")}`; (window as unknown as { __raw: number[] }).__raw = Array.from(r.levels)
}
</script>

<template>
  <div class="flex w-[400px] flex-col gap-4 p-6 pt-12">
    <LpWaveform v-model:progress="time" data-testid="a" :levels="a" :step-ms="100" :timeline="10" aria-label="Alice" @seek="(s) => seeks.push(s)" />
    <LpWaveform v-model:progress="time" data-testid="b" :levels="b" :step-ms="100" :offset="5" :timeline="10" muted aria-label="Bob" />
    <LpWaveform data-testid="loading" loading :levels="a" />
    <p data-testid="time">{{ time.toFixed(1) }}</p>
    <button type="button" data-testid="decode" @click="decode">decode</button>
    <p data-testid="decoded">{{ decoded }}</p>
  </div>
</template>
