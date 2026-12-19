import { reactive, ref } from "vue"
import { LpActivityLine, LpAlert, LpButton, LpCard, LpCollapse, useAttention, useElapsed } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Long waits",
  description:
    "Two pieces for a wait that takes a while: a server being created, a deploy, a reply.\n\n- `useElapsed(since, { stale })` counts from `since` (a date, a timestamp, an ISO string): `ms`, `label` (\"42s\", \"1m 12s\", in the locale's units from the `time` label scope; `format: \"clock\"` gives \"1:12\"), `stale` once the wait has run past `stale` ms and `staleIn` until then. It ticks on the elapsed second, not in a hidden tab, and stops with `active: false` (a finished job keeps its time). What \"longer than usual\" says is the app's.\n- `useAttention()` calls the viewer back to a tab they left: `call(\"Server ready\")` flashes the tab title between the message and the page's own title and, when notification permission is granted, sends a system notification. Both stop when the tab has focus again (or a click on the notification brings it back). In a focused tab `call` does nothing and returns false. `requestPermission()` asks from a click; `permission` and `calling` say where things stand.\n\nStart a wait below, switch to another tab and wait for it to end.",
  components: { LpActivityLine, LpAlert, LpButton, LpCard, LpCollapse },
  state: () => {
    const attention = useAttention()
    const since = ref<number | null>(null)
    const done = ref(false)
    let timer: ReturnType<typeof setTimeout> | undefined
    return reactive({
      since,
      done,
      wait: useElapsed(since, { stale: 8000, active: () => !done.value }),
      attention,
      start() {
        clearTimeout(timer)
        since.value = Date.now()
        done.value = false
        timer = setTimeout(() => {
          done.value = true
          attention.call({ title: "survival-01 is ready", body: "The server finished starting.", tag: "long-wait" })
        }, 14000)
      },
    })
  },
  template: `<LpCard class="flex w-[28rem] max-w-full flex-col gap-3 overflow-hidden">
  <LpActivityLine :active="!!since && !done" />
  <div class="flex items-center justify-between gap-3">
    <div>
      <p class="font-medium">{{ !since ? 'Create survival-01' : done ? 'survival-01 is ready' : 'Creating survival-01…' }}</p>
      <p class="text-sm tabular-nums text-muted">{{ since ? (done ? 'Took ' : 'Running for ') + wait.label : 'About 10 seconds' }}</p>
    </div>
    <LpButton size="sm" :variant="since && !done ? 'outline' : 'solid'" :disabled="!!since && !done" @click="start">{{ done ? 'Again' : 'Create' }}</LpButton>
  </div>
  <LpCollapse :open="wait.stale && !done">
    <LpAlert variant="warning">This is taking longer than usual. It will still finish; you can leave the tab.</LpAlert>
  </LpCollapse>
  <div class="flex items-center justify-between gap-3 border-t border-line pt-3 text-sm text-muted">
    <span>Notifications: {{ attention.permission }}</span>
    <LpButton v-if="attention.permission === 'default'" size="sm" variant="ghost" @click="attention.requestPermission()">Allow notifications</LpButton>
  </div>
</LpCard>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-card border border-line bg-surface-raised p-3 text-xs">
  <p class="font-semibold">Creating survival-01…</p>
  <p class="mt-1 tabular-nums text-muted">Running for 1m 12s</p>
  <p class="mt-2 rounded-small bg-warning-soft px-2 py-1 text-warning">Taking longer than usual</p>
</div>`,
} satisfies EntryDef
