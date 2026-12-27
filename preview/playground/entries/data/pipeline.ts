import { reactive } from "vue"
import { LpBadge, LpButton, LpPipeline, LpSegmented, LpStepMark, LpSwitch, overallStatus, type StepStatus } from "../../../../src"
import { deploySteps, thumbRun } from "../../support/process"
import type { EntryDef } from "../shared"

export default {
  name: "Pipeline",
  description:
    "A run of jobs and the state each is in: pending, running, success, failed, skipped, cancelled.\n\n- Durations come from `duration` or from `startedAt`/`finishedAt`; a running step's clock ticks on its own, paused while the tab is hidden.\n- The line fills behind passed steps and breaks where the run stopped; a running step sends a light along it.\n- Layouts: vertical (default) folds sub-steps and a `detail` slot under a step and opens failed or running ones by itself; horizontal is a strip, each description in a narrow column under its state, and scrolls sideways where it does not fit, with a fade on the edge that has more; compact turns it into marks with tooltips.\n- `follow` keeps the current step in view.\n- Not LpStepper: that is a wizard with one current step, this is a monitor where every step has its own state. LpStepMark is the glyph on its own.",
  components: { LpPipeline, LpButton, LpSwitch, LpSegmented, LpBadge, LpStepMark },
  state: () => {
    const s = reactive({
      steps: deploySteps(),
      orientation: "vertical",
      orientations: [
        { value: "vertical", label: "Vertical" },
        { value: "horizontal", label: "Horizontal" },
      ],
      compact: false,
      failNext: false,
      expanded: [] as string[],
      get overall(): StepStatus {
        return overallStatus(s.steps)
      },
      // One click moves the run on by one job, as a CI webhook would.
      advance(): void {
        const at = s.steps.findIndex((st) => st.status === "running")
        const now = Date.now()
        if (at !== -1) {
          const step = s.steps[at]
          const child = step.steps?.findIndex((c) => c.status === "running") ?? -1
          if (step.steps && child !== -1) {
            step.steps[child].status = "success"
            step.steps[child].duration = 800 + Math.round(Math.random() * 20000)
            const next = step.steps[child + 1]
            if (next) { next.status = "running"; next.startedAt = now; return }
          }
          step.status = s.failNext ? "failed" : "success"
          step.finishedAt = now
          if (s.failNext) {
            s.steps.slice(at + 1).forEach((st) => { st.status = "cancelled" })
            return
          }
        }
        const next = s.steps.findIndex((st) => st.status === "pending")
        if (next === -1) return
        // Docs did not change, so the docs job is skipped rather than run.
        if (s.steps[next].key === "lint") {
          s.steps[next].status = "skipped"
          return s.advance()
        }
        s.steps[next].status = "running"
        s.steps[next].startedAt = now
        const first = s.steps[next].steps?.[0]
        if (first) { first.status = "running"; first.startedAt = now }
      },
      reset() {
        s.steps = deploySteps()
        s.expanded = []
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-5">
  <div class="flex flex-wrap items-center gap-3">
    <LpButton size="sm" @click="advance()">Advance</LpButton>
    <LpButton size="sm" variant="soft" @click="reset()">Reset</LpButton>
    <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="failNext" /> Fail the next job</label>
    <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="compact" /> Compact</label>
    <LpSegmented v-model="orientation" :options="orientations" size="sm" />
  </div>
  <div class="flex items-center gap-2 text-sm text-muted">
    Run #4182
    <LpBadge size="sm" :tone="overall === 'failed' ? 'danger' : overall === 'success' ? 'success' : overall === 'running' ? 'brand' : 'neutral'">{{ overall }}</LpBadge>
  </div>
  <div class="max-h-96 overflow-y-auto rounded-card border border-line p-4">
    <LpPipeline
      v-model:expanded="expanded"
      :steps="steps"
      :orientation="orientation"
      :compact="compact"
      follow
    >
      <template #detail="{ step }">
        <pre v-if="step.status === 'failed'" class="overflow-x-auto rounded-control bg-danger-soft px-3 py-2 font-mono text-xs text-danger">error: process exited with code 1</pre>
        <span v-else class="text-xs text-muted">Logs for {{ step.label }} stream here.</span>
      </template>
    </LpPipeline>
  </div>

  <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="pending" :number="1" /> pending</span>
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="running" /> running</span>
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="success" /> success</span>
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="failed" /> failed</span>
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="skipped" /> skipped</span>
    <span class="inline-flex items-center gap-1.5"><LpStepMark status="cancelled" /> cancelled</span>
  </div>
</div>`,
  thumb: `<div class="flex w-72 flex-col gap-3">
  <LpPipeline :steps="tRun" orientation="horizontal" compact />
  <LpPipeline :steps="tRun" compact />
</div>`,
  thumbLoop: {
    every: 1400,
    frames: [
      { tRun: thumbRun(["success", "running", "pending", "pending"]) },
      { tRun: thumbRun(["success", "success", "running", "pending"]) },
      { tRun: thumbRun(["success", "success", "success", "running"]) },
      { tRun: thumbRun(["success", "success", "success", "success"]) },
      { tRun: thumbRun(["success", "success", "failed", "cancelled"]) },
      { tRun: thumbRun(["running", "pending", "pending", "pending"]) },
    ],
  },
} satisfies EntryDef
