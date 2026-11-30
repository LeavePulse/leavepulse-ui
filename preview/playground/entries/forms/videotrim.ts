import { reactive } from "vue"
import { LpVideoTrim, LpSwitch } from "../../../../src"
import videoTrimSample from "../../../assets/video-backdrop-sample.webm"
import type { EntryDef } from "../shared"

export default {
  name: "VideoTrim",
  description:
    "Pick a stretch of a video, and optionally an area of its picture, for a server to cut (ffmpeg) or blur.\n\n- Model: `v-model:range` is `[start, end]` in seconds; `change` fires once a move is done, for the save.\n- Limits: `maxClip` / `minClip` bound the length; a dragged handle stops at the limit, while I, O and a typed time move the other end along.\n- Zoom: the timeline zooms (wheel, pinch, buttons) down to two seconds across, so an hour-long recording still trims to the frame.\n- Region: `region-select` lets a rectangle be drawn on the picture (`v-model:region`, fractions 0..1 of the frame).\n- Keys inside: Space plays, ←/→ step a frame (Shift: a second), I/O set the ends at the playhead.\n- Loading: the video streams by range requests and keeps a same-origin session cookie; a load that fails emits `error` with cause \"load\", \"decode\" or \"unsupported\".",
  components: { LpVideoTrim, LpSwitch },
  state: () => reactive({ src: videoTrimSample, range: null as [number, number] | null, region: null as { x: number; y: number; w: number; h: number } | null, regionOn: true, limit: true, saved: "" }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-3">
  <div class="flex flex-wrap gap-4">
    <LpSwitch v-model="regionOn" label="Area to blur" />
    <LpSwitch v-model="limit" label="Clip at most 3 s" />
  </div>
  <LpVideoTrim
    v-model:range="range"
    v-model:region="region"
    :src="src"
    :max-clip="limit ? 3 : undefined"
    :region-select="regionOn"
    @change="(r) => (saved = r.join(' – ') + ' s')"
  />
  <p class="text-xs text-muted">Saved: {{ saved || "nothing yet" }}<template v-if="region"> · area {{ Math.round(region.w * 100) }}% × {{ Math.round(region.h * 100) }}%</template></p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="relative h-24 overflow-hidden rounded-card bg-black">
    <div class="absolute inset-0" style="background: linear-gradient(120deg, #0f172a, #1e3a8a 55%, #0f172a)" />
    <div class="absolute h-10 w-14 rounded-inner border-2 border-dashed border-white/90 bg-white/10 shadow-[0_0_0_9999px_rgb(0_0_0/0.3)] transition-[left,top] duration-(--duration-slow) ease-(--ease-emphasized)" :style="{ left: tBoxX + '%', top: tBoxY + '%' }" />
  </div>
  <div class="relative h-9 overflow-hidden rounded-control bg-surface-soft" style="background: repeating-linear-gradient(90deg, #1e293b 0 30px, #273449 30px 31px)">
    <div class="absolute inset-y-0 left-0 bg-black/55 transition-[width] duration-(--duration-slow) ease-(--ease-emphasized)" :style="{ width: tA + '%' }" />
    <div class="absolute inset-y-0 right-0 bg-black/55 transition-[left] duration-(--duration-slow) ease-(--ease-emphasized)" :style="{ left: tB + '%' }" />
    <div class="absolute inset-y-0 rounded-control border-y-2 border-white/85 transition-[left,width] duration-(--duration-slow) ease-(--ease-emphasized)" :style="{ left: tA + '%', width: (tB - tA) + '%' }" />
    <div v-for="x in [tA, tB]" class="absolute inset-y-1 w-2 -translate-x-1/2 rounded-inner bg-white/90 shadow transition-[left] duration-(--duration-slow) ease-(--ease-emphasized)" :style="{ left: x + '%' }" />
  </div>
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tA: 22, tB: 62, tBoxX: 55, tBoxY: 16 },
      { tA: 34, tB: 74, tBoxX: 18, tBoxY: 30 },
      { tA: 12, tB: 48, tBoxX: 40, tBoxY: 40 },
    ],
  },
} satisfies EntryDef
