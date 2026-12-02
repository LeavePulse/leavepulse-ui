<script setup lang="ts">
import { ref } from "vue"
import { LpCheckbox, LpRepeater, LpSelect, LpSlider } from "../../src"

const agreed = ref(false)
const volume = ref(40)
const fruit = ref("pear")
const fruits = [
  { value: "apple", label: "Apple" },
  { value: "pear", label: "Pear" },
]
const rows = ref([{ name: "One" }, { name: "Two" }])
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpCheckbox v-model="agreed" label="Agree" :default-value="false" />
    <p data-testid="agreed">{{ agreed }}</p>
    <LpSlider v-model="volume" :min="0" :max="100" :default-value="50" aria-label="Volume" class="w-64" />
    <p data-testid="volume">{{ volume }}</p>
    <LpSelect v-model="fruit" :options="fruits" aria-label="Fruit" default-value="apple" class="w-48" />
    <p data-testid="fruit">{{ fruit }}</p>
    <LpRepeater v-model="rows" label="Rows" :create-item="() => ({ name: 'New' })">
      <template #default="{ item }"><span data-testid="row">{{ item.name }}</span></template>
    </LpRepeater>
  </div>
</template>
