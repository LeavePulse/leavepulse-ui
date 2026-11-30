import { reactive } from "vue"
import { LpButton, LpIcon, LpModalNav, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ModalNav",
  description: "A dialog whose sections stand beside it: settings, a profile, a wizard you can skip around in. Takes LpSidebar's `items` or grouped `sections`; `navSide` moves the rail to the other side. Below `mobileBreakpoint` (default lg) it folds into a drawer the header's button opens. The `actions` slot (also on LpModal) puts controls for the whole dialog, such as a period, beside the close button.",
  components: { LpModalNav, LpButton, LpSegmented, LpIcon },
  state: () => {
    const s = reactive({
      open: false,
      glass: false,
      section: "activity",
      period: "week",
      periods: [
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
      ],
      sections: [
        {
          title: "Work",
          icon: "lucide:briefcase",
          collapsible: true,
          items: [
            { id: "activity", label: "Activity", icon: "lucide:activity", badge: 103 },
            { id: "voice", label: "Voice", icon: "lucide:mic", badge: 4 },
            { id: "reviews", label: "Reviews", icon: "lucide:star", badge: 16 },
          ],
        },
        {
          title: "Person",
          icon: "lucide:user",
          collapsible: true,
          items: [
            { id: "economy", label: "Economy", icon: "lucide:coins" },
            { id: "social", label: "Social", icon: "lucide:heart" },
          ],
        },
      ],
    })
    return s
  },
  template: `<div>
  <div class="flex flex-wrap gap-2">
    <LpButton variant="solid" @click="glass = false; open = true">Open</LpButton>
    <LpButton variant="outline" @click="glass = true; open = true">Open glass</LpButton>
  </div>

  <LpModalNav
    v-model:open="open"
    v-model="section"
    :sections="sections"
    :glass="glass"
    title="Staff member"
    description="Sections stay in view while you read one."
  >
    <template #actions>
      <LpSegmented v-model="period" :options="periods" size="sm" aria-label="Period" />
    </template>
    <p>Section: <strong>{{ section }}</strong>, period: <strong>{{ period }}</strong>.</p>
    <p class="text-muted">The list stands outside the dialog, in the same centring row — it takes none of the body's width. Narrow the window past lg and it folds into a drawer.</p>
    <template #footer>
      <LpButton variant="ghost" @click="open = false">Close</LpButton>
    </template>
  </LpModalNav>
</div>`,
  thumb: `<div class="flex items-start gap-2">
  <div class="flex w-24 flex-col gap-0.5 rounded-card border border-line bg-surface-raised p-1 text-xs shadow-panel">
    <span v-for="(s, i) in [{ icon: 'lucide:activity', label: 'Activity' }, { icon: 'lucide:mic', label: 'Voice' }, { icon: 'lucide:star', label: 'Reviews' }]" :key="s.label" class="flex items-center gap-1.5 rounded-inner px-2 py-1.5 transition-colors duration-300" :class="i === tSec ? 'bg-brand-soft text-brand' : 'text-ink'"><LpIcon :name="s.icon" :size="13" />{{ s.label }}</span>
  </div>
  <div class="w-44 rounded-card border border-line bg-surface-raised shadow-panel p-3">
    <div class="flex items-start justify-between gap-2"><span class="text-sm font-semibold text-ink">Staff member</span><LpIcon name="lucide:x" :size="14" class="text-muted" /></div>
    <p class="mt-1.5 text-xs text-muted">Sections stay in view while you read one.</p>
    <div class="mt-3 flex justify-end"><LpButton size="sm" variant="ghost">Close</LpButton></div>
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tSec: 0 }, { tSec: 1 }, { tSec: 2 }] },
} satisfies EntryDef
