import { reactive } from "vue"
import { LpBadge, LpButton, LpCard, LpGlowBorder, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Glow border",
  description:
    "A gradient running round the edge, for the one item that must be noticed first: a new release, the recommended option.\n\n- Several on one screen cancel each other out.\n- On a card it is LpCard's `glow`; LpGlowBorder wraps anything else (pass a radius class matching the child).\n- Pure CSS: the angle is a registered property, so where `@property` is missing (older WebKitGTK) and under reduced motion the ring is a still gradient.\n- `active` fades it out without changing the layout.",
  components: { LpGlowBorder, LpCard, LpBadge, LpButton, LpSwitch },
  state: () => reactive({ on: true }),
  template: `<div class="flex w-96 flex-col gap-4">
  <LpSwitch v-model="on" label="Highlighted" />
  <LpGlowBorder :active="on">
    <LpCard>
      <div class="flex items-center justify-between gap-2">
        <p class="m-0 text-sm font-medium text-ink">Fabric 0.16 pack</p>
        <LpBadge tone="brand">New</LpBadge>
      </div>
      <p class="m-0 mt-1 text-xs text-muted">Recommended for this instance.</p>
    </LpCard>
  </LpGlowBorder>
  <LpCard glow spotlight>
    <p class="m-0 text-sm text-ink">LpCard with glow and spotlight together.</p>
  </LpCard>
  <LpGlowBorder from="var(--color-success)" to="var(--color-brand)" :speed="2.5" :width="2" class="self-start rounded-pill">
    <LpButton class="rounded-pill">Update available</LpButton>
  </LpGlowBorder>
</div>`,
  thumb: `<div class="w-60">
  <LpCard glow>
    <div class="flex items-center justify-between gap-2">
      <p class="m-0 text-sm font-medium text-ink">Fabric pack</p>
      <LpBadge tone="brand">New</LpBadge>
    </div>
    <p class="m-0 mt-1 text-xs text-muted">Recommended.</p>
  </LpCard>
</div>`,
} satisfies EntryDef
