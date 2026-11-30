import { reactive } from "vue"
import { LpButton, LpCard, LpLoader, LpProgress, LpSkeleton, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Loading without layout jumps",
  description: "Reserve the shape of known content with Skeleton, use Loader when the duration is unknown, and show Progress only when a real fraction is available. Button's loading state handles its own spinner and keeps the label's width.",
  related: [
    { id: "skeleton", description: "A placeholder matching the shape and dimensions of the coming content." },
    { id: "loader", description: "An indeterminate wait, with an announcement and a delay to avoid flashing." },
    { id: "progress", description: "Measured progress with a known total." },
    { id: "button", description: "Use loading on the initiating action to preserve its width and block repeat submissions." },
  ],
  components: { LpSkeleton, LpLoader, LpProgress, LpButton, LpSwitch, LpCard },
  state: () => reactive({ loading: true }),
  template: `<div class="flex w-full max-w-md flex-col gap-5">
  <LpSwitch v-model="loading" label="Loading" />
  <LpCard class="flex h-28 flex-col justify-center gap-3" :aria-busy="loading">
    <LpSkeleton v-if="loading" class="space-y-3"><div class="lp-skeleton-item h-5 w-32 rounded-control" /><div class="lp-skeleton-item h-4 w-full rounded-control" /></LpSkeleton>
    <div v-else class="space-y-3"><h2 class="h-5 text-sm font-semibold">api-gateway</h2><p class="h-4 text-xs text-muted">Production · Frankfurt</p></div>
  </LpCard>
  <div class="flex h-10 items-center justify-between gap-4"><LpLoader :active="loading" :delay="0" label="Fetching service" /><LpButton class="ml-auto" :loading="loading">Refresh service</LpButton></div>
  <LpProgress :value="64" title="Downloading a known 100 MB file" tone="brand" label />
</div>`,
  thumb: `<LpCard class="w-64 space-y-3"><LpSkeleton class="h-4 w-28" /><LpSkeleton class="h-3 w-full" /><LpProgress :value="64" tone="brand" /></LpCard>`,
} satisfies EntryDef
