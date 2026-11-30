import { reactive } from "vue"
import { LpAvatar, LpButton, LpCard, LpSkeleton, LpSwap } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import type { EntryDef } from "../shared"

export default {
  thumbState: false,
  name: "Skeleton",
  description:
    "Loading placeholders, in two shapes. Bare, it is one pulsing block sized by your classes. Given content it becomes a WRAPPER and lends its pulse to any `.lp-skeleton-item` inside, at any depth, so a skeleton can be the real markup with its content swapped for divs, keeping the same flex, gaps and responsive classes instead of being rebuilt as a stack of bars.",
  components: { LpSkeleton, LpCard, LpAvatar, LpButton, LpSwap },
  state: () => {
    const s = reactive({
      avatarSample,
      loading: true,
      reload() {
        s.loading = true
        // Long enough to watch the placeholder, short enough to keep toggling.
        setTimeout(() => { s.loading = false }, 1600)
      },
    })
    setTimeout(() => { s.loading = false }, 1200)
    return s
  },
  template: `<div class="flex w-80 flex-col gap-8">
  <!-- Bare: one block per placeholder. -->
  <div class="flex flex-col gap-2">
    <LpSkeleton class="h-10 w-10" rounded="pill" />
    <LpSkeleton class="h-4 w-full" />
    <LpSkeleton class="h-4 w-2/3" />
  </div>

  <!-- Wrapper: the layout IS the skeleton. Reload and watch: the placeholder
       and the real content are the same LpCard with the same flex and gaps, so
       the card keeps its size and nothing below it jumps as the data lands. -->
  <div class="flex flex-col gap-3">
    <LpButton size="sm" variant="outline" :disabled="loading" @click="reload">
      {{ loading ? 'Loading…' : 'Reload' }}
    </LpButton>

    <LpCard variant="flat" padded>
      <LpSkeleton v-if="loading" class="flex flex-col gap-4">
        <div class="flex items-center gap-3">
          <div class="lp-skeleton-item size-10 shrink-0 rounded-pill bg-surface-soft" />
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <div class="lp-skeleton-item h-3.5 w-28 rounded-control bg-surface-soft" />
            <div class="lp-skeleton-item h-3 w-40 rounded-control bg-surface-soft" />
          </div>
          <div class="lp-skeleton-item h-8 w-20 shrink-0 rounded-control bg-surface-soft" />
        </div>
        <div class="flex flex-col gap-2">
          <div class="lp-skeleton-item h-3 w-full rounded-control bg-surface-soft" />
          <div class="lp-skeleton-item h-3 w-5/6 rounded-control bg-surface-soft" />
        </div>
      </LpSkeleton>

      <div v-else class="flex flex-col gap-4">
        <div class="flex items-center gap-3">
          <LpAvatar size="md" :src="avatarSample" alt="THEROER" />
          <div class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-sm font-medium text-ink">THEROER</span>
            <span class="truncate text-xs text-muted">theroer · owner</span>
          </div>
          <LpButton size="sm" variant="outline">Follow</LpButton>
        </div>
        <p class="m-0 text-sm leading-relaxed text-muted">
          Builds the control plane, the kit, and the launcher.
        </p>
      </div>
    </LpCard>
  </div>
</div>`,
  thumb: `<LpSwap :swap-key="tLoaded ? 'data' : 'wait'">
  <LpSkeleton v-if="!tLoaded" class="flex w-64 items-center gap-3">
    <div class="lp-skeleton-item size-10 shrink-0 rounded-pill bg-surface-soft" />
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <div class="lp-skeleton-item h-3.5 w-28 rounded-control bg-surface-soft" />
      <div class="lp-skeleton-item h-3 w-full rounded-control bg-surface-soft" />
      <div class="lp-skeleton-item h-3 w-2/3 rounded-control bg-surface-soft" />
    </div>
  </LpSkeleton>
  <div v-else class="flex w-64 items-center gap-3">
    <LpAvatar size="md" :src="tAvatar" alt="THEROER" />
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="truncate text-sm font-medium text-ink">THEROER</span>
      <span class="truncate text-xs text-muted">theroer · owner</span>
      <span class="truncate text-xs text-muted">Builds the kit and the launcher.</span>
    </div>
  </div>
</LpSwap>`,
  thumbLoop: { every: 2000, frames: [{ tLoaded: false, tAvatar: avatarSample }, { tLoaded: true }] },
} satisfies EntryDef
