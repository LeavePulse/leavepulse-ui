import { reactive } from "vue"
import { LpButton, LpSparkline, LpStat, LpStatGroup } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Stat group",
  description:
    "Metric tiles under one eyebrow heading. Every LpStat inside is a `tile` (the inset fill, 12px label with its icon, 28px figure in the UI font with tabular digits, the delta under it, then the hint) unless it names its own variant; the grid gives every tile the height of the tallest, so a hint on one does not leave the others short.\n\n- `columns`: 2, 3 or 4 from the `md` width up; unset, as many as there are tiles (up to 4).\n- `surface=\"card\"` (default) sets the group on the raised card; `none` for a group already inside one.\n- `#actions` beside the heading: a period, a link.\n\nOne shape for every metric row in an app, where four kinds of hand-made rows (a caps label over a bare figure, a chip with an icon, a small coloured number, a tile) used to compete.",
  components: { LpStatGroup, LpStat, LpSparkline, LpButton },
  state: () => reactive({ hours: 14, loading: false, week: [2, 3, 1.5, 4.6, 2.1, 0.8, 0] }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-4">
  <LpStatGroup title="Voice" icon="lucide:mic" description="This week, Monday to now">
    <template #actions><LpButton size="sm" variant="ghost" @click="hours += 1">+1 h</LpButton></template>
    <LpStat label="This week" icon="lucide:clock" :value="hours" value-suffix=" h" :delta="2.5" delta-suffix=" h" hint="Norm 16 h" />
    <LpStat label="Daily average" value="2 h 6 min" :delta="-4" delta-suffix="%" hint="vs last week" />
    <LpStat label="Best day" value="Thursday" hint="4 h 40 min" />
  </LpStatGroup>
  <LpStatGroup title="Support" icon="lucide:life-buoy" :columns="2">
    <LpStat label="Tickets closed" :value="38" :delta="6" />
    <LpStat label="First answer" value="3 min" :delta="-12" delta-suffix="%" invert-trend>
      <template #trend><LpSparkline :data="week" class="h-6 w-full" /></template>
    </LpStat>
  </LpStatGroup>
</div>`,
  thumb: `<div class="w-80"><LpStatGroup title="Voice" icon="lucide:mic" :columns="2">
  <LpStat label="This week" value="14 h" :delta="2.5" :animate-on-mount="false" />
  <LpStat label="Best day" value="Thu" hint="4 h 40 min" />
</LpStatGroup></div>`,
} satisfies EntryDef
