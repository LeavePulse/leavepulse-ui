import { reactive } from "vue"
import { LpButton, LpCard, LpLoader, LpProgress, LpSkeleton, LpSkeletonMorph, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Loading without layout jumps",
  description: "Reserve the shape of known content with a skeleton and let SkeletonMorph turn it into the content (the skeleton blurs away where it stood while the content settles in over it, and the box eases to the new height), use Loader when the duration is unknown, and show Progress only when a real fraction is available. Button's loading state handles its own spinner and keeps the label's width.",
  related: [
    { id: "skeleton", description: "A placeholder matching the shape and dimensions of the coming content." },
    { id: "skeleton-morph", description: "Crossfades the skeleton into the content instead of swapping them in one frame." },
    { id: "loader", description: "An indeterminate wait, with an announcement and a delay to avoid flashing." },
    { id: "progress", description: "Measured progress with a known total." },
    { id: "button", description: "Use loading on the initiating action to preserve its width and block repeat submissions." },
  ],
  components: { LpSkeleton, LpSkeletonMorph, LpLoader, LpProgress, LpButton, LpSwitch, LpCard },
  state: () => reactive({ loading: true }),
  template: `<div class="flex w-full max-w-md flex-col gap-5">
  <LpSwitch v-model="loading" label="Loading" />
  <LpCard class="flex h-28 flex-col justify-center">
    <LpSkeletonMorph :loading="loading">
      <template #skeleton><div class="space-y-3"><div class="lp-skeleton-item h-5 w-32 rounded-control" /><div class="lp-skeleton-item h-4 w-full rounded-control" /></div></template>
      <div class="space-y-3"><h2 class="h-5 text-sm font-semibold">api-gateway</h2><p class="h-4 text-xs text-muted">Production · Frankfurt</p></div>
    </LpSkeletonMorph>
  </LpCard>
  <div class="flex h-10 items-center justify-between gap-4"><LpLoader :active="loading" :delay="0" label="Fetching service" /><LpButton class="ml-auto" :loading="loading">Refresh service</LpButton></div>
  <LpProgress :value="64" title="Downloading a known 100 MB file" tone="brand" label />
</div>`,
  thumb: `<LpCard class="w-64 space-y-3"><LpSkeleton class="h-4 w-28" /><LpSkeleton class="h-3 w-full" /><LpProgress :value="64" tone="brand" /></LpCard>`,
} satisfies EntryDef
