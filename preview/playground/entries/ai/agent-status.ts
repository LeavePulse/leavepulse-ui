import { reactive } from "vue"
import { LpAgentStatus, LpButton } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "AgentStatus",
  description:
    "What an assistant or a background agent is up to, as a mark and a line: thinking, searching, writing, waiting on the person, done or failed.\n\n- One orb, a different motion per state: it swirls while thinking, sweeps while searching, pulses dots while writing, breathes while waiting, and settles into a tick or a cross that lands past its size. `mark=\"rays\"` turns a ring of rays instead; `mark=\"pixel\"` lights a 3×3 grid corner to corner.\n- `steps` rolls the line to the next step every `stepEvery` ms (2000 by default) while it works, staying on the last; `pill` draws it as a raised capsule whose width eases with the line.\n- `elapsedFormat=\"tenths\"` writes the count as a rolling \"2.1s\".\n- The line shines while it works and stops when it is done; `label` replaces the state's word, `elapsed` counts the seconds of the run.\n- `orbOnly` drops the line (the orb is then named by it). Changes and the finish are announced politely; under reduced motion the marks hold still.",
  components: { LpAgentStatus, LpButton },
  state: () => {
    const s = reactive({
      state: "thinking" as "idle" | "thinking" | "searching" | "writing" | "waiting" | "done" | "error",
      states: ["idle", "thinking", "searching", "writing", "waiting", "done", "error"],
      running: false,
      async run() {
        if (s.running) return
        s.running = true
        for (const [next, ms] of [["thinking", 1600], ["searching", 1800], ["writing", 2000], ["done", 0]] as const) {
          s.state = next
          if (ms) await new Promise((r) => setTimeout(r, ms))
        }
        s.running = false
      },
    })
    return s
  },
  template: `<div class="flex flex-col gap-5">
  <div class="flex flex-wrap gap-1.5">
    <LpButton v-for="name in states" :key="name" size="xs" :variant="state === name ? 'solid' : 'outline'" @click="state = name">{{ name }}</LpButton>
    <LpButton size="xs" variant="soft" :disabled="running" @click="run()">Play a run</LpButton>
  </div>
  <LpAgentStatus :state="state" elapsed size="lg" />
  <LpAgentStatus :state="state" label="Reading 12 sources" />
  <LpAgentStatus :state="state" mark="rays" pill :steps="['Reading 12 sources', 'Comparing the policies', 'Writing it up']" />
  <LpAgentStatus :state="state" mark="pixel" elapsed elapsed-format="tenths" />
  <div class="flex items-center gap-3 text-xs text-muted">
    <LpAgentStatus :state="state" orb-only size="sm" /> orb only, in a row of jobs
  </div>
</div>`,
  thumb: `<div class="flex flex-col items-start gap-2"><LpAgentStatus :state="tState" size="lg" /><LpAgentStatus :state="tState" mark="rays" pill /></div>`,
  thumbLoop: { every: 1600, frames: [{ tState: "thinking" }, { tState: "searching" }, { tState: "writing" }, { tState: "done" }] },
} satisfies EntryDef
