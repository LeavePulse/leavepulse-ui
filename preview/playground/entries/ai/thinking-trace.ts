import { reactive } from "vue"
import { LpButton, LpThinkingTrace } from "../../../../src"
import type { EntryDef } from "../shared"

const STEPS = [
  "Reading the question",
  { label: "Checking the team calendar", detail: "3 people out on the 14th" },
  "Comparing with the leave policy",
  "Looking for a quieter week",
  "Drafting a reply",
]

export default {
  name: "ThinkingTrace",
  description:
    "How an assistant got to its answer, step by step, then out of the way.\n\n- Steps arrive one at a time on a rail of bullets, `interval` ms apart (1100 by default, 500..2400): each fades and rises in, the newest one's bullet pulses and its words shimmer.\n- When the run is over it folds into one line, \"Thought for 6s ▾\", rolling from \"Thinking\". The line is a button: Enter or Space opens the steps again (aria-expanded); right-click or Shift+F10 offers show/hide and copying the steps.\n- `live` hands the pacing to the caller: steps show as they are pushed, `done` ends the run. A finished trace (an old message) mounts folded; `seconds` gives its length, `seconds: null` says it is not known and the line counts the steps (\"Steps: 3\").\n- The finish is announced. Under reduced motion nothing travels; the pacing stays.",
  components: { LpThinkingTrace, LpButton },
  state: () => {
    const s = reactive({
      steps: STEPS,
      run: 0,
      interval: 1100,
      liveSteps: [] as string[],
      liveDone: false,
      feeding: false,
      liveRun: 0,
      async feed() {
        if (s.feeding) return
        s.feeding = true
        s.liveRun++
        s.liveDone = false
        s.liveSteps = []
        for (const word of ["Opening the request", "Reading two earlier threads", "Checking the balance", "Writing the answer"]) {
          s.liveSteps = [...s.liveSteps, word]
          await new Promise((r) => setTimeout(r, 600 + Math.random() * 1400))
        }
        s.liveDone = true
        s.feeding = false
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-md flex-col gap-6">
  <div class="flex flex-col gap-2">
    <LpThinkingTrace :key="run" :steps="steps" :interval="interval" />
    <div><LpButton size="xs" variant="soft" @click="run++">Think again</LpButton></div>
  </div>
  <div class="flex flex-col gap-2">
    <LpThinkingTrace v-if="liveRun" :key="liveRun" :steps="liveSteps" live :done="liveDone" />
    <div><LpButton size="xs" variant="soft" :disabled="feeding" @click="feed()">Feed steps live</LpButton></div>
  </div>
  <LpThinkingTrace :steps="['Read the thread', 'Found the policy']" done :seconds="14" />
  <LpThinkingTrace :steps="['Read the thread', 'Found the policy', 'Wrote the reply']" done :seconds="null" />
</div>`,
  thumb: `<LpThinkingTrace :key="tRun" :steps="['Reading the question', 'Checking the calendar', 'Drafting a reply']" :interval="700" class="w-56" />`,
  thumbLoop: { every: 4200, frames: [{ tRun: 1 }, { tRun: 2 }] },
} satisfies EntryDef
