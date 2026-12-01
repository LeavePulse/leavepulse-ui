<script setup lang="ts">
import { ref } from "vue"
import { LpAgentStatus, LpThinkingTrace, type AgentState } from "../../src"

const timedOpen = ref(true)
const doneAt = ref<number[]>([])
const trace = ref<InstanceType<typeof LpThinkingTrace> | null>(null)

const liveSteps = ref<string[]>(["Reading the question"])
const liveDone = ref(false)

const pillState = ref<AgentState>("thinking")
const pixelState = ref<AgentState>("thinking")
/* The timed pieces start on a click, so a slow page load does not eat their first steps. */
const go = ref(false)
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-6 p-6">
    <button type="button" @click="go = true">start</button>
    <section data-testid="timed">
      <LpThinkingTrace
        v-if="go"
        ref="trace"
        v-model:open="timedOpen"
        :interval="900"
        :steps="['Reading the question', { label: 'Checking the calendar', detail: '3 conflicts' }, 'Drafting a reply']"
        @done="(s) => doneAt.push(s)"
      />
      <p data-testid="timed-open">{{ timedOpen }}</p>
      <p data-testid="timed-done">{{ doneAt.join(",") }}</p>
      <button type="button" @click="trace?.replay()">replay</button>
    </section>

    <section data-testid="live">
      <LpThinkingTrace :steps="liveSteps" live :done="liveDone" />
      <button type="button" @click="liveSteps = [...liveSteps, `Step ${liveSteps.length + 1}`]">add step</button>
      <button type="button" @click="liveDone = true">finish</button>
    </section>

    <section data-testid="history">
      <LpThinkingTrace :steps="['Old step']" done :seconds="42" />
    </section>

    <section data-testid="pill" class="flex flex-col items-start gap-2">
      <LpAgentStatus v-if="go" :state="pillState" mark="rays" pill :steps="['Reading sources', 'Comparing', 'Writing it up']" :step-every="1500" />
      <button type="button" @click="pillState = 'done'">pill done</button>
    </section>

    <section data-testid="pixel" class="flex flex-col items-start gap-2">
      <LpAgentStatus :state="pixelState" mark="pixel" elapsed elapsed-format="tenths" />
      <button type="button" @click="pixelState = 'done'">pixel done</button>
    </section>
  </div>
</template>
