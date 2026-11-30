import { LpAnimatedBeam, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Animated beam",
  description:
    "Lines between boxes with a light running along them: \"how it works\" on a landing page. Lay the boxes out in the slot as you like and mark each end with `data-beam=\"name\"`; `beams` connects them (`curve` bows a line, `reverse` runs it back, `tone` colours it). The lines follow the layout as it resizes. Decoration only; under reduced motion the light stands still. LpTopologyCanvas is the real, interactive map.",
  components: { LpAnimatedBeam, LpIcon },
  state: () => ({
    beams: [
      { from: "server", to: "agent" },
      { from: "agent", to: "panel", tone: "success" },
      { from: "panel", to: "discord", curve: -40, tone: "accent" },
      { from: "panel", to: "phone", curve: 40, reverse: true },
    ],
  }),
  template: `<LpAnimatedBeam :beams="beams" class="flex w-[40rem] max-w-full items-center justify-between py-10">
  <div v-for="b in [['server', 'lucide:server', 'Game server'], ['agent', 'lucide:cpu', 'Agent'], ['panel', 'lucide:layout-dashboard', 'Panel']]" :key="b[0]" :data-beam="b[0]" class="relative z-[1] flex flex-col items-center gap-1 text-xs text-muted"><span class="grid size-14 place-items-center rounded-card border border-line bg-surface-raised text-ink shadow-panel"><LpIcon :name="b[1]" :size="22" /></span>{{ b[2] }}</div>
  <div class="flex flex-col gap-10">
    <div data-beam="discord" class="relative z-[1] grid size-11 place-items-center rounded-full border border-line bg-surface-raised"><LpIcon name="lucide:message-circle" :size="18" /></div>
    <div data-beam="phone" class="relative z-[1] grid size-11 place-items-center rounded-full border border-line bg-surface-raised"><LpIcon name="lucide:smartphone" :size="18" /></div>
  </div>
</LpAnimatedBeam>`,
  thumbState: false,
  thumb: `<svg viewBox="0 0 200 60" class="w-56"><path d="M20 30 Q 100 0 180 30" fill="none" stroke="var(--color-line-strong)" stroke-width="1.5"/><path d="M20 30 Q 100 0 180 30" fill="none" stroke="var(--color-brand)" stroke-width="2" stroke-dasharray="30 200"/><rect x="5" y="18" width="24" height="24" rx="6" fill="var(--color-surface-raised)" stroke="var(--color-line)"/><rect x="170" y="18" width="24" height="24" rx="6" fill="var(--color-surface-raised)" stroke="var(--color-line)"/></svg>`,
} satisfies EntryDef
