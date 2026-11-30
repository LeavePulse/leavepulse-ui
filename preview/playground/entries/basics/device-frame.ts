import { LpDeviceFrame } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Device frame",
  description:
    "A screenshot or a live view in a device's frame, for landing pages and docs: `browser` (with `url` in its address bar), `phone`, or a desktop `window` (with `title`). The frame uses the theme's tokens; the slot fills the screen.",
  components: { LpDeviceFrame },
  template: `<div class="flex flex-wrap items-start gap-6">
  <LpDeviceFrame url="panel.leavepulse.net" class="w-96"><div class="grid h-48 place-items-center bg-surface text-sm text-muted">Your screenshot</div></LpDeviceFrame>
  <LpDeviceFrame device="phone" class="w-40"><div class="grid h-full place-items-center bg-surface text-xs text-muted">Mobile view</div></LpDeviceFrame>
</div>`,
  thumb: `<LpDeviceFrame url="panel.leavepulse.net" class="w-56"><div class="h-20 bg-surface" /></LpDeviceFrame>`,
} satisfies EntryDef
