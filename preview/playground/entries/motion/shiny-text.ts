import { reactive } from "vue"
import { LpSegmented, LpShinyText, LpSwitch } from "../../../../src"
import { options } from "../../support/text"
import type { EntryDef } from "../shared"

export default {
  name: "ShinyText",
  description:
    "Accent text with light moving through it, pure CSS.\n\n- `shine` keeps the tone and sweeps a band across it now and then: a \"New\" tag, a plan name, a status still at work.\n- `gradient` paints the word with the theme's brand, accent and action colours drifting across it, for a display headline.\n- The band moves toward the theme's ink, so it lightens on dark and darkens on light and never washes the word out.\n- Pauses off screen and in hidden tabs; stands still under reduced motion.",
  components: { LpShinyText, LpSegmented, LpSwitch },
  state: () => reactive({ tone: "brand", tones: options(["brand", "accent", "action", "ink"]), speed: 3, paused: false }),
  template: `<div class="flex w-[28rem] flex-col gap-5">
  <LpSegmented v-model="tone" :options="tones" size="sm" />
  <LpShinyText :tone="tone" :speed="speed" :paused="paused" class="text-3xl font-bold">Deploying to eu-west</LpShinyText>
  <LpShinyText variant="gradient" :speed="6" :paused="paused" as="h2" class="m-0 text-4xl font-extrabold tracking-tight">Leave Pulse</LpShinyText>
  <p class="m-0 text-sm text-muted">
    Upgrade to <LpShinyText :tone="tone" class="font-semibold">Pro</LpShinyText> for longer log history.
  </p>
  <label class="flex items-center gap-2 text-sm"><LpSwitch v-model="paused" /> Paused</label>
</div>`,
  thumb: `<div class="flex flex-col items-start gap-2">
  <LpShinyText :speed="2.4" class="text-2xl font-bold">Deploying…</LpShinyText>
  <LpShinyText variant="gradient" :speed="5" class="text-3xl font-extrabold tracking-tight">Leave Pulse</LpShinyText>
</div>`,
} satisfies EntryDef
