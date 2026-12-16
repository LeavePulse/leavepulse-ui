import { reactive } from "vue"
import { LpBadge } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Badge",
  description:
    "Status pills in tonal variants.\n\n- Pressable: `interactive` makes the chip a button (`to`/`href` a link), `pressed` a toggle chip with `aria-pressed`. Put one in a dropdown's trigger for a role that opens its menu. With `removable` too, the words are the button (`@press`) and the ✕ sits beside it.\n- `icon` puts any LpIcon before the words, sized to the badge's text and in its tone; the `leading` slot takes markup of your own there instead.\n- `wrap` lets long words (a role name) wrap and the chip grow to their height.",
  components: { LpBadge },
  state: () => reactive({ on: ["Events"], pressed: 0 }),
  template: `<div class="flex flex-wrap gap-2">
  <LpBadge tone="neutral" dot>Neutral</LpBadge>
  <LpBadge tone="brand" dot>Online</LpBadge>
  <LpBadge tone="action">Active</LpBadge>
  <LpBadge tone="success" dot>Success</LpBadge>
  <LpBadge tone="outline">Outline</LpBadge>
  <LpBadge tone="danger" dot>Error</LpBadge>
  <div class="flex w-full flex-wrap items-center gap-2">
    <LpBadge size="sm" icon="lucide:clock">2h</LpBadge>
    <LpBadge tone="brand" icon="lucide:shield">Moderator</LpBadge>
    <LpBadge tone="success" icon="lucide:check" size="lg">Verified</LpBadge>
    <LpBadge tone="warning" icon="lucide:triangle-alert" removable>Degraded</LpBadge>
  </div>
  <div class="flex w-full flex-wrap items-center gap-2">
    <LpBadge
      v-for="t in ['Events', 'Moderation', 'Support']"
      :key="t"
      interactive
      tone="brand"
      :pressed="on.includes(t)"
      @click="on = on.includes(t) ? on.filter((x) => x !== t) : [...on, t]"
    >{{ t }}</LpBadge>
    <LpBadge interactive removable @press="pressed++">Pressed {{ pressed }}</LpBadge>
    <LpBadge wrap class="w-40">A role name long enough to need a second line</LpBadge>
  </div>
</div>`,
  thumb: `<div class="flex max-w-64 flex-wrap justify-center gap-2">
  <LpBadge :tone="['brand', 'warning', 'neutral'][tStatus]" dot>{{ ["Online", "Away", "Offline"][tStatus] }}</LpBadge>
  <LpBadge tone="success" dot>Healthy</LpBadge>
  <LpBadge tone="action">Active</LpBadge>
  <LpBadge tone="danger" dot>Error</LpBadge>
  <LpBadge tone="neutral">Draft</LpBadge>
  <LpBadge tone="outline">v2.4</LpBadge>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tStatus: 0 }, { tStatus: 1 }, { tStatus: 2 }] },
} satisfies EntryDef
