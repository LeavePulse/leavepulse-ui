<script setup lang="ts">
import { createApp, h, onMounted, ref } from "vue"
import { LpButton, lpPropCheck } from "../../src"

const on = ref(false)
const reports = ref<string[]>([])
const host = ref<HTMLElement | null>(null)

onMounted(() => {
  if (!host.value) return
  createApp({
    render: () => [
      h(LpButton, { icon: "lucide:trash-2", variant: "ghost" }),
      h(LpButton, { icon: "lucide:pencil", variant: "ghost", "aria-label": "Edit" }),
      h(LpButton, { icon: "lucide:copy", variant: "ghost", hotkey: "Ctrl+Shift+C" }),
    ],
  })
    .use(lpPropCheck, { warn: (message) => reports.value.push(message) })
    .mount(host.value)
})
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <div class="flex gap-2">
      <LpButton variant="ghost" data-testid="ghost">Ghost</LpButton>
      <LpButton variant="ghost" tone="danger" icon="lucide:trash-2" data-testid="ghost-danger">Remove</LpButton>
      <LpButton variant="muted" tone="danger" data-testid="muted-danger">Muted</LpButton>
      <LpButton variant="outline" tone="danger" data-testid="outline-danger">Outline</LpButton>
      <LpButton variant="soft" tone="danger" data-testid="soft-danger">Soft</LpButton>
      <LpButton variant="solid" tone="danger" data-testid="solid-danger">Solid</LpButton>
      <LpButton variant="danger" data-testid="danger">Danger</LpButton>
    </div>
    <div class="flex gap-2">
      <LpButton variant="ghost" :pressed="on" data-testid="toggle" @click="on = !on">Meetings</LpButton>
      <LpButton variant="outline" :pressed="true" data-testid="outline-on">On</LpButton>
      <LpButton variant="outline" :pressed="false" data-testid="outline-off">Off</LpButton>
      <LpButton variant="ghost" data-testid="plain">Plain</LpButton>
    </div>
    <div ref="host" />
    <pre data-testid="reports">{{ reports.join("\n") }}</pre>
  </div>
</template>
