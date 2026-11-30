import { reactive } from "vue"
import { LpAvatar, LpBadge, LpButton, LpSkeletonMorph } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Skeleton morph",
  description:
    "The skeleton turns into the content instead of being swapped for it: the placeholder blurs away where it stood, the content sharpens in over it, and the box grows or shrinks to the content's height in one movement, so what is below slides rather than jumps.\n\n- `#skeleton` is laid out like LpSkeleton's wrapper form: the same markup with text swapped for `.lp-skeleton-item` blocks.\n- Going back to loading morphs the other way. `aria-busy` while loading; under reduced motion it switches at once.",
  components: { LpSkeletonMorph, LpAvatar, LpBadge, LpButton },
  state: () => {
    const s = reactive({
      loading: true,
      load: () => {
        s.loading = true
        setTimeout(() => (s.loading = false), 1200)
      },
    })
    setTimeout(() => (s.loading = false), 1200)
    return s
  },
  template: `<div class="flex w-96 max-w-full flex-col gap-3">
  <LpSkeletonMorph :loading="loading" class="rounded-card border border-line bg-surface-raised">
    <template #skeleton>
      <div class="flex items-center gap-3 p-4">
        <div class="lp-skeleton-item size-10 rounded-full" />
        <div class="flex flex-1 flex-col gap-2"><div class="lp-skeleton-item h-3.5 w-32" /><div class="lp-skeleton-item h-3 w-20" /></div>
      </div>
    </template>
    <div class="flex flex-col gap-3 p-4">
      <div class="flex items-center gap-3">
        <LpAvatar alt="Mia Torres" />
        <div class="flex-1"><p class="text-sm font-semibold">Mia Torres</p><p class="text-xs text-muted">Owner · since 2024</p></div>
        <LpBadge tone="success">Online</LpBadge>
      </div>
      <p class="text-sm text-muted">Runs the survival servers and the weekend events. Reachable on the team chat, slower by mail.</p>
    </div>
  </LpSkeletonMorph>
  <p class="text-sm text-muted">The rest of the page moves with it.</p>
  <LpButton size="sm" variant="outline" class="self-start" @click="load">Load again</LpButton>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-56 flex-col gap-2">
  <div class="flex items-center gap-2 rounded-card border border-line bg-surface-raised p-2.5 opacity-50 blur-[1px]"><span class="size-7 rounded-full bg-surface-soft" /><span class="flex flex-1 flex-col gap-1"><span class="h-2 w-24 rounded bg-surface-soft" /><span class="h-2 w-14 rounded bg-surface-soft" /></span></div>
  <div class="flex items-center gap-2 rounded-card border border-line bg-surface-raised p-2.5"><span class="size-7 rounded-full bg-gradient-to-br from-brand to-action" /><span class="flex flex-1 flex-col"><span class="text-xs font-semibold">Mia Torres</span><span class="text-[10px] text-muted">Owner</span></span><span class="rounded-pill bg-action-soft px-1.5 text-[10px] text-action">Online</span></div>
</div>`,
} satisfies EntryDef
