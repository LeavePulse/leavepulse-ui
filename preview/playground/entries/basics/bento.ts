import { LpBentoCard, LpBentoGrid, LpPattern, LpSparkline } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Bento grid",
  description:
    "Feature cards in different sizes: a landing page's \"what you get\", a launcher's \"what's new\". LpBentoGrid sets `columns` and the row height; each LpBentoCard spans `cols` and `rows`, with a visual (the slot), an icon, a title and a line; `href` makes it a link. On a phone every card is full width.",
  components: { LpBentoGrid, LpBentoCard, LpPattern, LpSparkline },
  template: `<LpBentoGrid :columns="3" row-height="11rem" class="w-[44rem] max-w-full">
  <LpBentoCard title="Live console" description="Logs, commands and history, in the browser." icon="lucide:terminal" :cols="2">
    <div class="h-full bg-[oklch(0.17_0_0)] p-3 font-mono text-[11px] text-white/70">[INFO] Done (3.2s)!<br />&gt; list<br />There are 4 of 20 players online</div>
  </LpBentoCard>
  <LpBentoCard title="Backups" description="Every night, kept for 14 days." icon="lucide:archive" :rows="2">
    <div class="relative isolate h-full"><LpPattern variant="dots" :size="14" /></div>
  </LpBentoCard>
  <LpBentoCard title="Performance" icon="lucide:activity" href="#">
    <div class="grid h-full place-items-center"><LpSparkline :data="[18, 19, 20, 19.5, 17, 19.8, 20, 20]" area :width="180" :height="50" /></div>
  </LpBentoCard>
  <LpBentoCard title="Mods" description="One click from the catalogue." icon="lucide:puzzle" />
</LpBentoGrid>`,
  thumb: `<div class="grid w-56 grid-cols-3 gap-1.5"><div class="col-span-2 h-12 rounded-control border border-line bg-surface-raised" /><div class="row-span-2 rounded-control border border-line bg-surface-raised" /><div class="h-12 rounded-control border border-line bg-surface-raised" /><div class="h-12 rounded-control border border-line bg-surface-raised" /></div>`,
} satisfies EntryDef
