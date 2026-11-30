import { reactive } from "vue"
import { LpButton, LpChecklist } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Checklist",
  description:
    "A short list of things to do, ticked off as they are done: getting started with a new server, a release's steps.\n\n- `v-model` is the ids done. A row is a checkbox the person ticks, or `auto` for a step the app marks when it happens elsewhere (the first deploy). `href` sends the person to do it.\n- The bar and the count fill as steps are done, a tick draws itself and the label fades back. When the last one is done the list says so, emits `complete`, plays the success sound when sound is on, and `celebrate` bursts confetti from it.",
  components: { LpChecklist, LpButton },
  state: () => {
    const s = reactive({
      done: ["account"],
      steps: [
        { id: "account", label: "Create your account" },
        { id: "server", label: "Add a server", description: "Point the agent at it and it shows up here.", href: "#servers" },
        { id: "domain", label: "Connect a domain", href: "#domains" },
        { id: "deploy", label: "Ship your first deploy", description: "Ticks itself when it lands.", auto: true },
      ],
      shipIt: () => { if (!s.done.includes("deploy")) s.done = [...s.done, "deploy"] },
      reset: () => { s.done = ["account"] },
    })
    return s
  },
  template: `<div class="flex w-96 max-w-full flex-col gap-3">
  <LpChecklist v-model="done" :items="steps" title="Get started" celebrate />
  <div class="flex gap-2">
    <LpButton size="sm" variant="outline" @click="shipIt">Simulate the first deploy</LpButton>
    <LpButton size="sm" variant="ghost" @click="reset">Reset</LpButton>
  </div>
</div>`,
  thumb: `<LpChecklist :model-value="tDone" :items="[{ id: 'a', label: 'Create account' }, { id: 'b', label: 'Add a server' }, { id: 'c', label: 'Deploy' }]" class="w-56" />`,
  thumbLoop: { every: 1100, frames: [{ tDone: ["a"] }, { tDone: ["a", "b"] }, { tDone: ["a", "b", "c"] }] },
} satisfies EntryDef
