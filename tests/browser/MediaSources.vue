<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue"
import { LpLightbox, LpQrScanner, LpVideoBackdrop, LpVideoCompress, LpVideoPlayer, LpVideoTrim, createAudioPlayer, htmlEngine, type MediaInput, type MediaOpener, type QrReader, type StillSource, type VideoTranscoder } from "../../src"
import LpConfigProvider from "../../src/components/LpConfigProvider.vue"
import sample from "../../preview/assets/video-backdrop-sample.webm"

/* Everything the media components take besides an address, one at a time: ?as= */
const as = new URLSearchParams(location.search).get("as") ?? "file"
const said = ref<string[]>([])
const say = (what: string) => said.value.push(what)

const file = shallowRef<File>()
onMounted(async () => (file.value = new File([await (await fetch(sample)).blob()], "clip.webm", { type: "video/webm" })))

const opener: MediaOpener = (el) => {
  say("open")
  el.src = sample
  return () => say("close")
}
const broken: MediaOpener = (_, { fail }) => void setTimeout(() => fail("load"), 50)

const canvas = document.createElement("canvas")
canvas.width = 640
canvas.height = 360
const paint = (hue: number) => {
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = `hsl(${hue} 70% 45%)`
  ctx.fillRect(0, 0, 640, 360)
  ctx.fillStyle = "white"
  ctx.font = "80px sans-serif"
  ctx.fillText(String(Math.round(hue)), 40, 200)
}
paint(0)
setInterval(() => paint((performance.now() / 20) % 360), 50)

const source = computed<MediaInput | undefined>(() => (as === "file" ? file.value : as === "stream" ? canvas.captureStream(20) : as === "broken" ? broken : as === "address" ? "app:clip" : opener))
const shown = ref(true)

/* A sheet of two stills, red and blue. */
const sheet = document.createElement("canvas")
sheet.width = 320
sheet.height = 90
const ctx = sheet.getContext("2d")!
ctx.fillStyle = "rgb(255 0 0)"
ctx.fillRect(0, 0, 160, 90)
ctx.fillStyle = "rgb(0 0 255)"
ctx.fillRect(160, 0, 160, 90)
const stills: StillSource = (seconds) => ({ image: sheet, x: seconds < 3 ? 0 : 160, y: 0, width: 160, height: 90 })

/* A surface that is no element: the app's own clock over a canvas. */
class Own extends EventTarget {
  duration = 40
  paused = true
  volume = 1
  muted = false
  playbackRate = 1
  private at = 0
  private since = 0
  get currentTime() {
    return this.paused ? this.at : this.at + (performance.now() - this.since) / 1000
  }
  set currentTime(seconds: number) {
    this.at = seconds
    this.since = performance.now()
    this.tell("seeking", "seeked", "timeupdate")
  }
  tell(...names: string[]) {
    for (const name of names) this.dispatchEvent(new Event(name))
  }
  play() {
    this.since = performance.now()
    this.paused = false
    this.tell("play", "playing")
  }
  pause() {
    this.at = this.currentTime
    this.paused = true
    this.tell("pause")
  }
}
const own = new Own()
setTimeout(() => own.tell("loadedmetadata", "durationchange"), 100)

const server: Partial<VideoTranscoder> = {
  available: () => true,
  probe: async () => ({ duration: 6, width: 640, height: 360, bytes: 1000, hasAudio: false }) as never,
  estimate: () => null,
  async transcode(given, { onProgress, maxHeight }) {
    onProgress?.(0.5)
    say(`sent ${given.name} ${maxHeight}`)
    return new File(["x"], "server.mp4", { type: "video/mp4" })
  },
}

const reader: QrReader = (frame) => ({ text: `mine ${frame.videoWidth}` })
const held = canvas.captureStream(20)

const player = createAudioPlayer({
  remember: false,
  mediaSession: false,
  engine: htmlEngine({
    element: () => {
      const el = new Audio()
      el.muted = true
      say("element")
      return el
    },
  }),
})
</script>

<template>
  <div class="mx-auto max-w-2xl p-4">
    <LpConfigProvider v-if="as === 'address'" :config="{ media: { open: (src) => (src.startsWith('app:') ? opener : undefined) } }">
      <LpVideoPlayer :src="source" title="Clip" :remember="false" />
    </LpConfigProvider>
    <LpVideoPlayer v-else-if="as === 'surface'" title="Clip" :remember="false" :stills="stills">
      <template #media="{ use }"><div :ref="() => use(own)" class="size-full bg-[linear-gradient(120deg,#234,#a52)]" data-test="own" /></template>
    </LpVideoPlayer>
    <LpVideoTrim v-else-if="as === 'trim'" :src="opener" :stills="stills" />
    <template v-else-if="as === 'compress'"><LpVideoCompress v-if="file" :file="file" :transcoder="server" @done="(out) => say(out.name)" /></template>
    <div v-else-if="as === 'backdrop'" class="relative h-60"><LpVideoBackdrop :src="opener" :crossfade="1" play-with-reduced-motion @loaded="say('loaded')" /></div>
    <LpLightbox v-else-if="as === 'viewer'" open :items="[{ src: '/watch/1', kind: 'video', title: 'Embed' }]"><template #video="{ item }"><p data-test="embed">{{ item.src }}</p></template></LpLightbox>
    <LpQrScanner v-else-if="as === 'qr'" :camera="held" :reader="reader" @detect="(hit) => say(`${hit.source} ${hit.text}`)" />
    <button v-else-if="as === 'audio'" type="button" @click="player.play({ id: 'a', title: 'A', src: file })">Play {{ player.status.value }}</button>
    <LpVideoPlayer v-else-if="shown" :src="source" title="Clip" :stills="as === 'stills' ? stills : undefined" :remember="false" />
    <button type="button" data-test="hide" @click="shown = false">Hide</button>
    <output data-test="said">{{ said.join(",") }}</output>
    <output data-test="held">{{ held.getTracks()[0]!.readyState }}</output>
  </div>
</template>
