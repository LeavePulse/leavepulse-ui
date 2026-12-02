import { reactive } from "vue"
import { LpAlert, LpButton, LpShift } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Alert",
  description:
    "Inline callout with info, success, warning and danger variants, an automatic icon (overridable) and an optional title.\n\n- Screen readers: the difference you cannot see. Only `danger` interrupts the reader (role=\"alert\"); the rest are read when the reader reaches them, so a page that opens with an info banner does not shout it.\n- Late alerts: one that appears later, like \"Settings saved\" below, takes `live=\"polite\"` to be announced once the reader is free; `live=\"assertive\"` interrupts, `false` stays quiet. The line under each example spells out what the reader does.\n- Styling: a `class` is merged into the variant's own, so `p-3` or `rounded-control` replaces the default rather than racing it.",
  components: { LpAlert, LpButton, LpShift },
  state: () => {
    const s = reactive({ saved: false, collecting: false, collected: false })
    return Object.assign(s, {
      collect() {
        s.collecting = true
        s.collected = false
        setTimeout(() => {
          s.collecting = false
          s.collected = true
        }, 1500)
      },
    })
  },
  template: `<div class="flex w-full max-w-lg flex-col gap-3">
  <LpAlert variant="info" title="Heads up">Your invoice is due in 3 days.</LpAlert>
  <p class="-mt-1.5 text-xs text-muted">Screen reader: read in place, no interruption.</p>
  <LpAlert variant="success">Payment received — thank you.</LpAlert>
  <LpAlert variant="warning" title="Action needed">Verify your billing address to continue.</LpAlert>
  <LpAlert variant="danger" title="Payment failed">We couldn't charge your card.</LpAlert>
  <p class="-mt-1.5 text-xs text-muted">Screen reader: interrupts and reads it at once (role="alert").</p>
  <LpAlert busy>Collecting data from every source…</LpAlert>
  <p class="-mt-1.5 text-xs text-muted">busy: the loader takes the icon's place and the alert is announced politely.</p>
  <LpAlert variant="warning" icon="lucide:wifi-off" title="Reconnecting" busy>Changes are not sent until the connection is back.</LpAlert>
  <LpAlert icon="lucide:refresh-cw" title="Syncing" busy>Reading the latest state.</LpAlert>
  <p class="-mt-1.5 text-xs text-muted">busy with its own icon: a turn (refresh, rotate, loader) turns, any other breathes.</p>
  <LpAlert v-if="collecting || collected" :busy="collecting" :variant="collected ? 'success' : 'info'">{{ collected ? "Collected from 6 sources." : "Collecting from 6 sources…" }}</LpAlert>
  <p v-if="collecting || collected" class="-mt-1.5 text-xs text-muted">Once busy ends the alert stays a polite region, so the result replacing "Collecting…" is announced too.</p>
  <LpButton variant="outline" size="sm" class="self-start" :loading="collecting" @click="collect">Collect, then show the result</LpButton>
  <LpShift>
    <Transition enter-from-class="opacity-0 -translate-y-1" leave-to-class="opacity-0 -translate-y-1" enter-active-class="transition duration-200" leave-active-class="transition duration-150">
      <div v-if="saved" class="flex flex-col gap-1.5">
        <LpAlert variant="success" live="polite">Settings saved.</LpAlert>
        <p class="text-xs text-muted">Screen reader: announces "Settings saved" when it finishes what it is reading (live="polite").</p>
      </div>
    </Transition>
  </LpShift>
  <LpButton variant="outline" size="sm" class="self-start" @click="saved = !saved">{{ saved ? "Hide" : "Save settings" }}</LpButton>
</div>`,
  thumb: `<div class="flex w-72 flex-col gap-2">
  <LpAlert variant="info" title="Heads up">Invoice due in 3 days.</LpAlert>
  <LpAlert :variant="['success', 'warning', 'danger'][tAlert]">{{ ["Payment received.", "Card expires soon.", "Payment failed."][tAlert] }}</LpAlert>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tAlert: 0 }, { tAlert: 1 }, { tAlert: 2 }] },
} satisfies EntryDef
