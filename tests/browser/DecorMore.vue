<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpDynamicIsland, LpImageTrail, LpLiquidToggle, LpRadialMenu, LpSkeletonMorph } from "../../src"

const pixel = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#0bf"/></svg>')
const items = [
  { id: "note", label: "Note", icon: "lucide:sticky-note" },
  { id: "image", label: "Image", icon: "lucide:image" },
  { id: "link", label: "Link", icon: "lucide:link", disabled: true },
  { id: "task", label: "Task", icon: "lucide:square-check" },
]
const picked = ref("")
const view = ref<string | null>(null)
const live = ref(false)
const loading = ref(true)
</script>

<template>
  <div class="flex flex-col items-start gap-8 p-6">
    <LpImageTrail :images="[pixel]" :spacing="30" size="2rem" class="h-40 w-80 border border-line" data-testid="trail">
      <p class="p-3 text-sm">Hero</p>
    </LpImageTrail>

    <div class="grid h-56 w-56 place-items-center">
      <LpRadialMenu :items="items" label="Add" @select="(i) => (picked = i.id)" />
    </div>
    <p data-testid="picked">{{ picked }}</p>

    <LpDynamicIsland :view="view" data-testid="island">
      <template #wide><div class="w-64 p-3 text-sm">Uploading build</div></template>
    </LpDynamicIsland>
    <div class="flex gap-2">
      <LpButton size="sm" @click="view = 'wide'">Wide</LpButton>
      <LpButton size="sm" @click="view = null">Bare</LpButton>
    </div>

    <LpLiquidToggle v-model="live" label="Go live" />
    <p data-testid="live">{{ live }}</p>

    <LpSkeletonMorph :loading="loading" immediate class="w-72 border border-line" data-testid="morph">
      <template #skeleton><div class="lp-skeleton-item h-6 w-40" /></template>
      <div class="flex h-32 items-center p-3 text-sm">Loaded content</div>
    </LpSkeletonMorph>
    <LpButton size="sm" @click="loading = !loading">Toggle loading</LpButton>
  </div>
</template>
