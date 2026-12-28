<script setup lang="ts">
import { onBeforeUnmount } from "vue"
import { applyTheme, createAudioPlayer, createMixEngine, dark, LpButton, LpPlayerSeek } from "../../src"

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
const track = {
  id: "call",
  title: "Call",
  parts: [
    { id: "ann", title: "Ann", src: url("ann") },
    { id: "bob", title: "Bob", src: url("bob"), offset: 1.5 },
    { id: "eve", title: "Eve", src: url("eve"), offset: 6 },
  ],
}
player.load([track])
const place = (id: string) => {
  const el = made.find((one) => one.src.endsWith(`voice-${id}.wav`))
  return el ? { at: el.currentTime, paused: el.paused, muted: el.muted, rate: el.playbackRate } : null
}
Object.assign(window, { mix, player, place, track })
onBeforeUnmount(() => player.destroy())
</script>

<template>
  <div class="flex w-96 flex-col gap-3 p-6 text-ink">
    <LpButton data-testid="toggle" @click="player.toggle()">{{ player.showsPause.value ? "Pause" : "Play" }}</LpButton>
    <p data-testid="status">{{ player.status.value }}</p>
    <LpPlayerSeek :player="player" />
    <ul>
      <li v-for="part in mix.parts.value" :key="part.id" :data-testid="part.id">{{ part.title }} {{ part.audible ? "heard" : "silent" }} {{ part.waiting ? "waiting" : "" }} {{ part.failed ? "failed" : "" }}</li>
    </ul>
  </div>
</template>
