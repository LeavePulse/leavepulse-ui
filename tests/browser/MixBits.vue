<script setup lang="ts">
import { onBeforeUnmount } from "vue"
import { applyTheme, createAudioPlayer, createMixEngine, dark, LpButton, LpPlayerSeek, LpPlayerVoices, type PlayerPart, type PlayerVoiceLevels } from "../../src"

/*
 * Three voices, each a tone of its own in its own file, begun at its own
 * moment: real sound through real <audio>. `/tests/browser/voice-*.wav` is
 * answered by the test, late or never when it wants to.
 */
applyTheme(dark)
const made: HTMLAudioElement[] = []
const Real = window.Audio
window.Audio = class extends Real {
  constructor() {
    super()
    made.push(this)
  }
} as typeof Audio

const mix = createMixEngine({ patience: 1 })
const player = createAudioPlayer({ engine: mix.engine, remember: false, exclusive: false })
const url = (id: string) => new URL(`voice-${id}.wav`, new URL("/tests/browser/", location.href)).href
const query = new URLSearchParams(location.search)
/* `&many`: forty people, by one file. */
const MANY = Array.from({ length: 40 }, (_, i): PlayerPart => ({ id: `p${i}`, title: `Person ${i + 1}`, src: `${url("ann")}?${i}`, offset: i % 5 }))
const wave = (seed: number) => Array.from({ length: 100 }, (_, i) => ((i * 37 + seed * 53) % 200) + 20)
const levels: Record<string, PlayerVoiceLevels> = { ann: wave(1), eve: null }
if (query.has("many")) for (const { id } of MANY) levels[id] = wave(Number(id.slice(1)))
const track = {
  id: "call",
  title: "Call",
  parts: query.has("many") ? MANY : [
    { id: "ann", title: "Ann", src: url("ann") },
    { id: "bob", title: "Bob", src: url("bob"), offset: 1.5 },
    { id: "eve", title: "Eve", src: url("eve"), offset: 6 },
  ],
}
/* `&later`: loaded by the test, once the page is. */
if (!query.has("later")) player.load([track])
const place = (id: string) => {
  const el = made.find((one) => one.src.endsWith(`voice-${id}.wav`))
  return el ? { at: el.currentTime, paused: el.paused, muted: el.muted, rate: el.playbackRate } : null
}
Object.assign(window, { mix, player, place, track })
onBeforeUnmount(() => player.destroy())
</script>

<template>
  <div class="flex flex-col gap-3 bg-surface p-6 text-ink" :style="{ width: query.get('w') ? `${query.get('w')}px` : '24rem' }">
    <LpButton data-testid="toggle" @click="player.toggle()">{{ player.showsPause.value ? "Pause" : "Play" }}</LpButton>
    <p data-testid="status">{{ player.status.value }}</p>
    <LpPlayerSeek :player="player" />
    <ul>
      <li v-for="part in mix.parts.value" :key="part.id" :data-testid="part.id">{{ part.title }} {{ part.audible ? "heard" : "silent" }} {{ part.waiting ? "waiting" : "" }} {{ part.failed ? "failed" : "" }}</li>
    </ul>
    <LpPlayerVoices :mix="mix" :player="player" :levels="levels" />
  </div>
</template>
