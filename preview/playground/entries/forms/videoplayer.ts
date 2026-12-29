import { reactive } from "vue"
import { LpIcon, LpVideoPlayer } from "../../../../src"
import videoTrimSample from "../../../assets/video-backdrop-sample.webm"
import type { EntryDef } from "../shared"

export default {
  name: "VideoPlayer",
  description:
    "A video with the kit's own controls, the same in Chromium, Firefox and WebKitGTK and in every theme.\n\n- Seek bar: shows what is buffered and, under the pointer, the time and a still of that moment.\n- Volume and speed are remembered between videos and shared with VideoTrim.\n- Captions from `<track>` children; picture in picture where the browser has it; fullscreen of the whole player, with its menus opening inside it.\n- Controls step aside while it plays and come back on any movement.\n- Keys: Space/K, J/L, ←/→, ↑/↓, M, F, C, 0–9, < >.\n- Wheel on the seek bar: a sideways swipe (or Shift + wheel) scrubs, the bar's width being the whole video; with the bar focused a notch nudges as ←/→ do. A plain wheel elsewhere, or at an end, scrolls the page.\n- Not tied to an address or to the browser's decoder: `src` also takes a file, a `MediaStream` (shown with a Live mark instead of the seek bar) or a function that opens it (hls.js, a DASH player); the `media` slot puts any surface with a clock under the same controls; `stills` takes the seek bar's pictures from the app's own sheet. `lpConfig({ media: { open } })` sets the way of opening for the whole app.\n- Right-click for speed, copy time and copy frame.",
  components: { LpVideoPlayer, LpIcon },
  state: () => reactive({ src: videoTrimSample, events: [] as string[] }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-3">
  <LpVideoPlayer
    :src="src"
    title="Sample clip"
    @play="events.unshift('play')"
    @pause="events.unshift('pause')"
    @ended="events.unshift('ended')"
  />
  <p class="text-xs text-muted">Events: {{ events.slice(0, 4).join(", ") || "none yet" }}</p>
</div>`,
  thumb: `<div class="relative h-36 w-64 overflow-hidden rounded-card bg-black">
  <div class="absolute inset-0" style="background: linear-gradient(120deg, #0f172a, #1e3a8a 55%, #0f172a)" />
  <div class="absolute top-1/2 left-1/2 grid size-11 -translate-1/2 place-items-center rounded-full bg-black/45 ring-1 ring-white/20 transition-[opacity,scale] duration-(--duration-medium) ease-(--ease-emphasized)" :class="tPlay ? 'scale-90 opacity-0' : 'opacity-100'">
    <LpIcon name="lucide:play" :size="20" class="translate-x-0.5 text-white" />
  </div>
  <div class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-3 pt-6 pb-2">
    <div class="h-1 overflow-hidden rounded-pill bg-white/25">
      <div class="h-full rounded-pill bg-white transition-[width] ease-linear" :style="{ width: tAt + '%', transitionDuration: tPlay ? '1800ms' : '220ms' }" />
    </div>
    <div class="mt-1.5 flex items-center gap-2 text-white/85">
      <LpIcon :name="tPlay ? 'lucide:pause' : 'lucide:play'" :size="12" />
      <LpIcon name="lucide:volume-2" :size="12" />
      <span class="font-mono text-[9px] text-white/70">0:0{{ Math.round(tAt / 17) }}.0 / 0:06.0</span>
    </div>
  </div>
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tPlay: false, tAt: 8 },
      { tPlay: true, tAt: 38 },
      { tPlay: true, tAt: 68 },
      { tPlay: false, tAt: 68 },
    ],
  },
} satisfies EntryDef
