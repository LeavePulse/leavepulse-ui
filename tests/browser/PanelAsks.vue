<script setup lang="ts">
import { ref } from "vue"
import { LpSwitch, LpTable, useForm } from "../../src"

const form = useForm({ initial: { proxied: false }, validate: (v) => (v.proxied ? {} : { proxied: "Turn it on" }) })
const records = [
  { id: "a", name: "www", system: false },
  { id: "b", name: "_acme", system: true },
  { id: "c", name: "mail", system: false },
]
const selected = ref<string[]>([])
</script>

<template>
  <main class="flex flex-col gap-6 p-6">
    <LpSwitch v-bind="form.field('proxied')" label="Proxied" data-testid="switch" />
    <button type="button" @click="form.handleSubmit(() => {})()">Check</button>
    <LpTable
      v-model:selected="selected"
      :rows="records"
      row-key="id"
      selectable
      :can-select="(row) => !row.system"
      :columns="[{ key: 'name', label: 'Name' }]"
    />
    <p data-testid="selected">{{ selected.join(",") }}</p>
  </main>
</template>
