import { reactive } from "vue"
import { LpButton, LpTimeline } from "../../../../src"
import type { EntryDef } from "../shared"

const ago = (min: number) => new Date(Date.now() - min * 60_000)

export default {
  name: "Timeline",
  description:
    "What happened, in order: a server's restarts and deploys, an audit log, backups, a launcher's patch notes.\n\n- Each item: `title`, `description`, `time` (a Date/ISO/epoch reads as relative time; any other string shows as written), `icon`, `tone` (success, warning, danger, brand, neutral).\n- `#item` adds a body of the app's own under an event (a link, a diff, a button).\n- `pending` adds a last event still underway, its dot pulsing. An ordered list to a screen reader.",
  components: { LpTimeline, LpButton },
  state: () =>
    reactive({
      events: [
        { id: 1, title: "Deployed v1.21.4", description: "By Mia · 3 plugins updated", time: ago(4), icon: "lucide:rocket", tone: "success" },
        { id: 2, title: "Restarted", description: "Scheduled daily restart", time: ago(62), icon: "lucide:rotate-cw" },
        { id: 3, title: "TPS dropped to 12", time: ago(190), icon: "lucide:triangle-alert", tone: "warning" },
        { id: 4, title: "Backup completed", time: ago(60 * 26), tone: "brand" },
        { id: 5, title: "Server created", time: "March 3" },
      ],
    }),
  template: `<div class="w-96 max-w-full">
  <LpTimeline :items="events" pending="Deploying v1.21.5…">
    <template #item="{ item }">
      <LpButton v-if="item.id === 1" size="xs" variant="ghost" class="mt-1 self-start">View changes</LpButton>
    </template>
  </LpTimeline>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-52 flex-col gap-3 text-xs">
  <div v-for="(t, i) in ['Deployed v1.21.4', 'Restarted', 'TPS dropped', 'Backup done']" :key="i" class="relative flex items-center gap-2">
    <span class="size-2.5 rounded-full" :class="['bg-action', 'bg-muted', 'bg-accent', 'bg-brand'][i]" />
    <span class="flex-1">{{ t }}</span><span class="text-muted">{{ [4, 62, 190, 26][i] }}{{ i === 3 ? 'h' : 'm' }}</span>
  </div>
</div>`,
} satisfies EntryDef
