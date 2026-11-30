import { reactive } from "vue"
import { LpButton, LpPopover } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Popover",
  description:
    "Anchored overlays. Popover takes side/align, `side-offset`, `panel-class` (width/padding/overflow, merged so `w-72 p-0` replaces the default width and padding) and a controllable `v-model:open`; left unbound it stays uncontrolled.",
  components: { LpPopover, LpButton },
  state: () => reactive({ open: false }),
  template: `<div class="flex flex-wrap items-center gap-3">
  <LpPopover>
    <template #trigger><LpButton variant="ghost">Open popover</LpButton></template>
    <p class="font-semibold text-ink">Popover content</p>
    <p class="mt-1 text-muted">Anchored, animated, on the popover z-layer.</p>
  </LpPopover>
  <!-- Controlled + configured: wider panel, larger offset, end-aligned. -->
  <LpPopover
    v-model:open="open"
    align="end"
    :side-offset="10"
    panel-class="w-72 p-5"
  >
    <template #trigger>
      <LpButton variant="outline">Controlled ({{ open ? 'open' : 'closed' }})</LpButton>
    </template>
    <p class="font-semibold text-ink">v-model:open</p>
    <p class="mt-1 text-muted">The trigger label tracks the open state via v-model.</p>
  </LpPopover>
  <!-- No heading inside: aria-label names the dialog for screen readers. -->
  <LpPopover aria-label="Quick filters">
    <template #trigger><LpButton variant="ghost">Unlabelled panel</LpButton></template>
    <p class="text-muted">Announced as "Quick filters".</p>
  </LpPopover>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-1.5">
  <LpButton variant="outline" size="sm">Open popover</LpButton>
  <div class="w-56 rounded-control border border-line bg-surface-overlay p-3 text-sm shadow-panel transition duration-300 ease-out" :class="tShow ? '' : '-translate-y-1 scale-95 opacity-0'">
    <p class="font-semibold text-ink">Popover content</p>
    <p class="mt-1 text-xs text-muted">Anchored to its trigger.</p>
  </div>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tShow: true }, { tShow: true }, { tShow: false }] },
} satisfies EntryDef
