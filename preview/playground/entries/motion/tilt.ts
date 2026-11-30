import { LpBadge, LpCard, LpTilt } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Tilt",
  description:
    "Pointer-tracking 3D tilt wrapper — rotates toward the cursor with an optional glare sweep and hover lift. Wrap any card.",
  components: { LpTilt, LpCard, LpBadge },
  template: `<div class="flex flex-wrap gap-6">
  <LpTilt class="w-56">
    <LpCard class="flex flex-col gap-2">
      <span class="font-semibold text-ink">Default tilt</span>
      <span class="text-sm text-muted">Move the pointer across the card.</span>
    </LpCard>
  </LpTilt>
  <LpTilt glare :max="16" :lift="8" class="w-56">
    <LpCard class="flex flex-col gap-2">
      <span class="font-semibold text-ink">Glare + stronger</span>
      <span class="text-sm text-muted">max=16, lift=8, glare on.</span>
      <LpBadge tone="brand">Hover me</LpBadge>
    </LpCard>
  </LpTilt>
</div>`,
  thumb: `<LpTilt glare :max="16" :lift="8" class="w-56">
  <LpCard class="flex flex-col gap-2">
    <span class="font-semibold text-ink">Tilt</span>
    <span class="text-sm text-muted">Leans toward the pointer.</span>
    <LpBadge tone="brand" class="self-start">Hover me</LpBadge>
  </LpCard>
</LpTilt>`,
} satisfies EntryDef
