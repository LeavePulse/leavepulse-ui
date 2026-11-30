import { reactive } from "vue"
import { LpBadge, LpButton, LpCard, LpRelativeTime, LpSwitch, useIdle, useOnline, usePolling } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Live data",
  description:
    "The plumbing under a panel's live widgets.\n\n- `usePolling(task, { interval })` runs the task on a timer the way a status widget should: paused in a hidden tab and offline (catching up once on return), never two runs at once, backing off after failures, cancelled through the AbortSignal it hands the task. Returns `data`, `error`, `loading`, `updatedAt`, `refresh()`, `pause()`, `resume()`.\n- `useOnline()`, `useDocumentVisible()`, `useIdle(ms)` (with `lastActive` and `reset`), `useDocumentTitle(title, count)` for \"(3) Console\" in the tab.\n- `v-busy` keeps a region's content and size while an action runs on it: dimmed, a spinner over it, inert and `aria-busy` until it lets go. A skeleton is for content not there yet; this is for content that must not be touched for a moment.",
  components: { LpBadge, LpButton, LpCard, LpRelativeTime, LpSwitch },
  state: () => {
    let tps = 20
    const poll = usePolling(
      async () => {
        await new Promise((r) => setTimeout(r, 250))
        tps = Math.max(8, Math.min(20, tps + (Math.random() - 0.6) * 3))
        return { tps: Math.round(tps * 10) / 10, players: 12 + Math.round(Math.random() * 6) }
      },
      { interval: 2000 },
    )
    const s = reactive({
      poll,
      online: useOnline(),
      idle: useIdle(15_000).idle,
      restarting: false,
      restart: () => {
        s.restarting = true
        setTimeout(() => (s.restarting = false), 2200)
      },
    })
    return s
  },
  template: `<div class="flex w-96 max-w-full flex-col gap-3">
  <div v-busy="{ busy: restarting, label: 'Restarting' }" class="rounded-card">
    <LpCard class="flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <span class="font-semibold">survival-01</span>
        <LpBadge :tone="online ? 'success' : 'warning'" size="sm">{{ online ? 'Online' : 'Offline' }}</LpBadge>
      </div>
      <div class="grid grid-cols-2 gap-3 text-sm">
        <div><p class="text-xs text-muted">TPS</p><p class="text-xl font-semibold tabular-nums">{{ poll.data?.tps ?? '—' }}</p></div>
        <div><p class="text-xs text-muted">Players</p><p class="text-xl font-semibold tabular-nums">{{ poll.data?.players ?? '—' }}</p></div>
      </div>
      <p class="text-xs text-muted">Updated <LpRelativeTime v-if="poll.updatedAt" :date="poll.updatedAt" /><span v-else>—</span>{{ poll.loading ? ' · refreshing…' : '' }}</p>
      <div class="flex gap-2">
        <LpButton size="sm" variant="outline" :feedback="false" @click="poll.refresh()">Refresh</LpButton>
        <LpButton size="sm" variant="outline" :feedback="false" @click="poll.active ? poll.pause() : poll.resume()">{{ poll.active ? 'Pause' : 'Resume' }}</LpButton>
        <LpButton size="sm" variant="danger" :feedback="false" class="ms-auto" @click="restart">Restart</LpButton>
      </div>
    </LpCard>
  </div>
  <p class="text-xs text-muted">{{ idle ? 'You look away (15 s idle).' : 'Active.' }} Polling pauses in a hidden tab.</p>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-card border border-line bg-surface-raised p-3 text-xs">
  <div class="flex justify-between"><span class="font-semibold">survival-01</span><span class="rounded-pill bg-action-soft px-1.5 text-action">Online</span></div>
  <div class="mt-2 grid grid-cols-2"><div><p class="text-muted">TPS</p><p class="text-lg font-semibold">19.8</p></div><div><p class="text-muted">Players</p><p class="text-lg font-semibold">14</p></div></div>
  <p class="mt-1 text-muted">Updated 2s ago</p>
</div>`,
} satisfies EntryDef
