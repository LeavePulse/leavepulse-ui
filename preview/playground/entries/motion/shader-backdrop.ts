import { reactive } from "vue"
import { LpSegmented, LpShaderBackdrop, LpSlider, LpSwitch, SHADER_PRESETS } from "../../../../src"
import { presetOptions } from "../../support/looks"
import type { EntryDef } from "../shared"

export default {
  name: "ShaderBackdrop",
  description:
    "A slowly moving background drawn with WebGL in the theme's colours: aurora, silk, grain, dots, dither, contours, drift, vortex or bloom. `colors` takes three colours of your own, a cover's for one. A CSS still of the same look sits underneath and takes over where WebGL is missing, software-only or too slow (WebKitGTK), under reduced motion, or with `still`. Draws only while visible, caps its frame rate, blends to a new theme's colours, and frees its GL context on unmount.",
  components: { LpShaderBackdrop, LpSegmented, LpSlider, LpSwitch },
  state: () => reactive({ presets: presetOptions, preset: "aurora", intensity: 0.7, speed: 1, paused: false, still: false, mode: "" }),
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-4">
  <LpSegmented v-model="preset" :options="presets" size="sm" />
  <div class="relative h-64 overflow-hidden rounded-card border border-line">
    <LpShaderBackdrop :preset="preset" :intensity="intensity" :speed="speed" :paused="paused" :still="still" @fallback="mode = 'still (' + $event + ')'" />
    <div class="relative flex h-full flex-col items-center justify-center gap-1 text-center">
      <div class="text-xl font-semibold text-ink">Welcome back</div>
      <div class="text-sm text-muted">Text stays readable over every look.</div>
    </div>
  </div>
  <div class="grid grid-cols-2 gap-4 text-sm text-muted">
    <label class="flex flex-col gap-2">Intensity <LpSlider v-model="intensity" :min="0" :max="1" :step="0.05" /></label>
    <label class="flex flex-col gap-2">Speed <LpSlider v-model="speed" :min="0" :max="3" :step="0.1" /></label>
    <label class="flex items-center gap-2"><LpSwitch v-model="paused" /> Paused</label>
    <label class="flex items-center gap-2"><LpSwitch v-model="still" /> CSS still only</label>
  </div>
  <p v-if="mode" class="text-xs text-muted">WebGL not used: {{ mode }}</p>
</div>`,
  thumb: `<div class="relative h-40 w-72 overflow-hidden rounded-card border border-line">
  <LpShaderBackdrop :preset="tPreset" />
  <div class="relative flex h-full items-end p-3 text-xs font-medium capitalize text-ink">{{ tPreset }}</div>
</div>`,
  thumbLoop: { every: 2600, frames: SHADER_PRESETS.map((tPreset) => ({ tPreset })) },
} satisfies EntryDef
