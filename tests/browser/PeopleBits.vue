<script setup lang="ts">
import { ref } from "vue"
import { LpAvatarGroup, LpImageCompare, LpPasswordInput, LpPasswordStrength, LpReactions, LpWheelPicker, type Reaction } from "../../src"

const people = ["Ada Lovelace", "Alan Turing", "Grace Hopper", "Linus T", "Margaret H", "Ken T", "Dennis R"].map((name) => ({ name, menu: [{ label: "Message" }] }))
const password = ref("")
const split = ref(0.5)
const reactions = ref<Reaction[]>([{ emoji: "👍", count: 2, people: ["Ada", "Alan"] }])
function react(emoji: string, on: boolean) {
  const found = reactions.value.find((r) => r.emoji === emoji)
  if (found) {
    found.count += on ? 1 : -1
    found.mine = on
    reactions.value = reactions.value.filter((r) => r.count > 0)
  } else reactions.value = [...reactions.value, { emoji, count: 1, mine: true }]
}
const hour = ref(9)
const hours = Array.from({ length: 24 }, (_, i) => ({ value: i, label: String(i).padStart(2, "0"), disabled: i === 10 }))
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpAvatarGroup :items="people" :max="4" />
    <div class="w-72">
      <LpPasswordInput v-model="password" label="Password" />
      <LpPasswordStrength :value="password" checklist class="mt-2" />
    </div>
    <LpImageCompare v-model="split" class="h-40 w-80">
      <template #before><div class="size-full bg-danger" /></template>
      <template #after><div class="size-full bg-brand" /></template>
    </LpImageCompare>
    <p data-testid="split">{{ split.toFixed(2) }}</p>
    <LpReactions :items="reactions" @toggle="react" />
    <p data-testid="reactions">{{ reactions.map((r) => `${r.emoji}${r.count}${r.mine ? '*' : ''}`).join(" ") }}</p>
    <div class="w-24"><LpWheelPicker v-model="hour" :options="hours" label="Hour" /></div>
    <p data-testid="hour">{{ hour }}</p>
  </div>
</template>
