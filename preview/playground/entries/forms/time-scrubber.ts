import { reactive } from "vue"
import { LpTimeScrubber } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "TimeScrubber",
  description:
    "A time of day picked by scrubbing a ruler under a fixed mark; the model is the same \"HH:mm\" as LpTimeField.\n\n- Scale: 2px per minute (`px-per-minute`). Ticks stand tall and dark at the mark and fall off in height and ink toward the edges; hours carry their numbers.\n- Throw: on release the landing is decided at once — the coast at the release speed, snapped to `step` (5/15/30 min), capped at `max-coast` minutes — and one near-critical spring carries the ruler there with half the hand's speed. The model takes the landing the moment you let go.\n- A tap brings the time under it to the mark.\n- Wheel: a mouse notch is one step (quick notches add up); a sideways swipe or Shift + wheel drags the ruler and settles on the step; at either end the page scrolls on.\n- Sound: a tick per step that passes the mark, a firmer tap on the hour (when sound is on).\n- The readout's changed digits blur-swap.\n- Keyboard: a slider. Arrows step, PageUp/PageDown an hour, Home/End the ends. Right-click (or Shift+F10): now, round to the hour, an hour either way. `min`/`max` bound it.",
  components: { LpTimeScrubber },
  state: () => reactive({ at: "09:00", evening: "19:30" }),
  template: `<div class="flex w-96 flex-col gap-6">
  <LpTimeScrubber v-model="at" />
  <LpTimeScrubber v-model="evening" :step="5" :hour-cycle="12" locale="en-US" min="17:00" max="23:00" />
  <p class="text-xs text-muted">value: {{ at }} · {{ evening }}</p>
</div>`,
  thumb: `<LpTimeScrubber :model-value="tAt" class="w-56" />`,
  thumbLoop: { every: 1400, frames: [{ tAt: "09:00" }, { tAt: "10:15" }, { tAt: "08:30" }] },
} satisfies EntryDef
