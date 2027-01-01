<script setup lang="ts">
import { ref } from "vue"
import { LpAgentStatus, LpChatComposer, LpChatMessage, LpGhostInput, type AgentState, type ChatMessageDraft } from "../../src"

const state = ref<AgentState>("thinking")
const draft = ref("")
const busy = ref(false)
const sent = ref<ChatMessageDraft[]>([])
const stopped = ref(0)
const rejected = ref<string[]>([])
function send(d: ChatMessageDraft) {
  sent.value.push(d)
  busy.value = true
}
const query = ref("")
const taken = ref<string[]>([])
const COMMON = ["deploy to production", "deploy to staging", "rollback last release"]
const suggest = (text: string) => COMMON.find((c) => c.startsWith(text.toLowerCase()) && c !== text.toLowerCase()) ?? ""
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-6 p-6">
    <LpAgentStatus :state="state" elapsed />
    <div class="flex gap-2">
      <button v-for="s in ['thinking', 'writing', 'done', 'error']" :key="s" type="button" @click="state = s as AgentState">{{ s }}</button>
    </div>
    <LpChatComposer
      v-model="draft"
      :busy="busy"
      :max-length="40"
      accept=".txt,image/*"
      :max-bytes="1000"
      @send="send"
      @stop="(busy = false), stopped++"
      @rejected="(r) => rejected.push(...r.map((x) => `${x.file.name}:${x.cause}`))"
    />
    <p data-testid="rejected">{{ rejected.join(",") }}</p>
    <p data-testid="sent">{{ sent.map((d) => `${d.text}|${d.files.length}`).join(";") }}</p>
    <p data-testid="stopped">{{ stopped }}</p>
    <LpGhostInput v-model="query" :suggest="suggest" :debounce="0" label="Command" @accept="(t) => taken.push(t)" />
    <p data-testid="query">{{ query }}</p>
    <section data-testid="turns">
      <LpChatMessage plain text="One" />
      <LpChatMessage plain text="Two" continued />
      <LpChatMessage plain text="Three" :author="{ name: 'Mira' }" />
      <LpChatMessage plain text="Four" :author="{ name: 'Mira' }" continued />
    </section>
  </div>
</template>
