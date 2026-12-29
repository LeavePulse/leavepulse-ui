<script setup lang="ts">
import { ref } from "vue"
import { LpAvatar, LpObjectRow, LpPipeline, LpQuota, LpShift, LpSidebar, LpStickyScroll } from "../../src"

const tall = ref(40)
const picture = ref("/one.svg")
const servers = [
  { id: "a", label: "Shop", icon: "lucide:server", status: { state: "online" as const } },
  { id: "b", label: "Forum", icon: "lucide:server", status: { state: "down" as const, label: "Crashed" } },
]
const LONG = "Pull the image from the registry of the team that owns it"
</script>

<template>
  <div class="flex flex-col gap-6 p-4">
    <button data-testid="small" @click="tall = 80">small</button>
    <button data-testid="big" @click="tall = 480">big</button>
    <LpShift data-testid="shift"><div :style="{ height: `${tall}px` }" class="bg-surface-soft" /></LpShift>

    <button data-testid="swap" @click="picture = '/two.svg'">swap</button>
    <button data-testid="broken" @click="picture = '/missing.svg'">broken</button>
    <LpAvatar data-testid="avatar" name="Ada Lovelace" alt="" :src="picture" size="xl" />

    <LpObjectRow data-testid="named" interactive><template #title>Keycard <b>A-112</b></template></LpObjectRow>
    <LpObjectRow data-testid="off" disabled icon="lucide:key" title="Old key" sub="Held by nobody" value="3 d" />

    <div class="w-48"><LpPipeline data-testid="steps" :steps="[{ key: 'x', label: LONG, status: 'failed' }]" /></div>
    <LpQuota data-testid="quota" label="Hours" :used="12.5" :limit="20" unit="h" hide-footer />
    <LpStickyScroll data-testid="tour" :steps="[{ id: '1', title: 'One' }, { id: '2', title: 'Two' }]" :ui="{ step: 'opacity-80' }" />
    <LpSidebar data-testid="side" class="h-60 w-60" :items="servers" />
  </div>
</template>
