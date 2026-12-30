<script setup lang="ts">
import { reactive } from "vue"
import { LpDropzone, LpDynamicIsland, LpFormField, LpAddressInput, LpGauge, LpPie, LpSlider, LpStatus } from "../../src"
/* Props that change what a part looks like, switched from the test. */
const s = reactive({ marks: true, full: false, sorted: false, percent: true, pill: false, sm: false, bare: false, off: false, view: "a" as string | null, level: 40 })
;(window as unknown as { s: typeof s }).s = s
const slices = [{ label: "Logs", value: 61 }, { label: "Containers", value: 412 }, { label: "Images", value: 186 }, { label: "Volumes", value: 143 }]
const address = { line: "Karlova 12", city: "Prague", postalCode: "110 00", country: "CZ" }
</script>

<template>
  <main class="flex w-[44rem] flex-col items-start gap-6 bg-surface p-6 text-ink">
    <div data-w="gauge"><LpGauge :value="64" label="CPU" unit="%" :show-thresholds="s.marks" :variant="s.full ? 'full' : 'semi'" :size="160" /></div>
    <div data-w="pie" class="w-full"><LpPie :slices="slices" :sort-by-size="s.sorted" :show-percent="s.percent" /></div>
    <div data-w="status"><LpStatus state="down" :variant="s.pill ? 'pill' : 'inline'" :size="s.sm ? 'sm' : 'md'" :hide-label="s.bare" /></div>
    <div data-w="drop" class="w-full"><LpDropzone title="Drop files" hint="Up to 5 MB" :disabled="s.off" /></div>
    <div data-w="address" class="w-full"><LpFormField label="Address" :disabled="s.off"><LpAddressInput :model-value="address" /></LpFormField></div>
    <div data-w="slider" class="w-80"><LpSlider v-model="s.level" label="Volume" /></div>
    <div data-w="rail" class="w-80"><LpSlider v-model="s.level" variant="rail" aria-label="Rail" /></div>
    <div data-w="island"><LpDynamicIsland :view="s.view"><template #a><div class="w-72 p-4 text-sm">Uploading</div></template><template #b><div class="w-40 p-2 text-sm">Done</div></template></LpDynamicIsland></div>
  </main>
</template>
