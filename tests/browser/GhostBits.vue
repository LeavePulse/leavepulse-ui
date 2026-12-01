<script setup lang="ts">
import { ref } from "vue"
import { LpGhostInput, LpSelectionActions, type SelectionAction, type SelectionActionEvent, type SelectionReplaceEvent } from "../../src"

const line = ref("")
const taken = ref<string[]>([])
const asked = ref<number[]>([])
let start = 0
const suggest = (text: string) => {
  asked.value.push(Math.round(performance.now() - start))
  return "hi sam, quick update on the launch".startsWith(text.toLowerCase()) ? "hi sam, quick update on the launch" : ""
}
const typed = () => (start = performance.now())

const draft = ref("Pistachio holds the top slot all weekend. Churn it first thing Saturday.")
const replaced = ref<SelectionReplaceEvent[]>([])
const chosen = ref<string[]>([])
const actions: SelectionAction[] = [
  { id: "explain", label: "Explain", icon: "lucide:message-circle", note: true, run: async () => "It means make it early." },
  { id: "rewrite", label: "Rewrite", icon: "lucide:pen-line", run: async () => "Make it early on Saturday." },
  { id: "tone", label: "Tone" },
]
function onAction(e: SelectionActionEvent) {
  chosen.value.push(e.action.id)
  if (e.action.id === "tone") e.replace(Promise.resolve("CHURN"))
}
</script>

<template>
  <div class="flex flex-col gap-10 p-10">
    <div class="w-96">
      <LpGhostInput v-model="line" :suggest="suggest" label="Draft" :debounce="500" :stream="45" @input="typed" @keydown="typed" @accept="(t) => taken.push(t)" />
      <p data-testid="line">{{ line }}</p>
      <p data-testid="taken">{{ taken.join("|") }}</p>
      <p data-testid="asked">{{ asked.join(",") }}</p>
    </div>

    <button type="button" data-testid="before">before</button>
    <LpSelectionActions
      v-model:text="draft"
      :actions="actions"
      :think="300"
      class="w-96 text-sm leading-6"
      data-testid="model-host"
      @action="onAction"
      @replace="(e) => replaced.push(e)"
    />
    <p data-testid="draft">{{ draft }}</p>
    <p data-testid="replaced">{{ replaced.map((r) => `${r.before}->${r.after}@${r.from}`).join("|") }}</p>
    <p data-testid="chosen">{{ chosen.join(",") }}</p>

    <LpSelectionActions class="w-96 text-sm" data-testid="slot-host" :think="300" @action="onAction">
      <p>Static copy: the slot keeps its own words.</p>
    </LpSelectionActions>
    <LpSelectionActions class="w-96 text-sm" data-testid="dom-host" :actions="actions" :think="300" @action="onAction">
      <p>Plain words to churn through here.</p>
    </LpSelectionActions>
  </div>
</template>
