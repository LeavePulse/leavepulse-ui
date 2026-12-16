<script setup lang="ts">
import { ref } from "vue"
import { LpBadge, LpCatalogItem, LpSegmented } from "../../src"

const sizes = ["sm", "md", "lg"] as const
const tones = ["neutral", "brand", "success", "warning", "danger", "outline"] as const
const long = [
  { value: "overview", label: "Обзор сервера" },
  { value: "players", label: "Игроки и сессии" },
  { value: "plugins", label: "Плагины и моды" },
  { value: "backups", label: "Резервные копии" },
  { value: "console", label: "Консоль" },
]
const short = [
  { value: "a", label: "Day" },
  { value: "b", label: "Week" },
  { value: "c", label: "Month" },
]
const iconOpts = [
  { value: "list", icon: "lucide:list", label: "List" },
  { value: "grid", icon: "lucide:layout-grid", label: "Grid" },
  { value: "board", icon: "lucide:columns-3", label: "Board" },
]
const density = [
  { value: "compact", label: "Compact" },
  { value: "default", label: "Default" },
  { value: "comfortable", label: "Comfortable" },
]
const iconValue = ref("list")
const densityValue = ref("default")
const fitValue = ref("b")
const shrinkValue = ref("players")
const scrollValue = ref("overview")
const jellyValue = ref("overview")
const aboveClicks = ref(0)
</script>

<template>
  <div class="flex flex-col gap-4 bg-surface p-4 text-ink">
    <div class="flex flex-wrap items-center gap-2" data-test="badges">
      <template v-for="size in sizes" :key="size">
        <LpBadge v-for="tone in tones" :key="tone" :data-test="`badge-${size}-${tone}`" :size="size" :tone="tone" icon="lucide:clock">2h</LpBadge>
      </template>
      <LpBadge data-test="badge-leading" removable>
        <template #leading><span data-test="own-mark" class="size-2 rounded-full bg-current" /></template>
        Custom
      </LpBadge>
      <LpBadge data-test="badge-plain">Plain</LpBadge>
    </div>
    <div class="w-[40rem]" data-test="box-fit"><LpSegmented v-model="fitValue" data-test="seg-fit" :options="short" aria-label="Fit" /></div>
    <button data-test="above" class="h-6 text-xs" @click="aboveClicks++">above {{ aboveClicks }}</button>
    <div class="-mt-3 w-[30rem]" data-test="box-shrink"><LpSegmented v-model="shrinkValue" data-test="seg-shrink" :options="long" aria-label="Shrink" /></div>
    <div class="w-[12rem]" data-test="box-scroll"><LpSegmented v-model="scrollValue" data-test="seg-scroll" :options="long" aria-label="Scroll" /></div>
    <div class="w-[12rem]" data-test="box-jelly"><LpSegmented v-model="jellyValue" data-test="seg-jelly" :options="long" pill="jelly" aria-label="Jelly" /></div>
    <div class="w-[14rem]" data-test="box-block"><LpSegmented v-model="scrollValue" data-test="seg-block" :options="long" block aria-label="Block" /></div>
    <div class="w-40 p-1" data-test="box-icons"><LpSegmented v-model="iconValue" data-test="seg-icons" :options="iconOpts" aria-label="View" /></div>
    <div class="w-[17rem] p-1" data-test="box-icons-wide"><LpSegmented v-model="iconValue" data-test="seg-icons-wide" :options="iconOpts" aria-label="View wide" /></div>
    <div class="w-24 p-1" data-test="box-icons-tight"><LpSegmented v-model="iconValue" data-test="seg-icons-tight" :options="iconOpts" aria-label="View tight" /></div>
    <div class="w-56 p-1" data-test="box-density"><LpSegmented v-model="densityValue" data-test="seg-density" :options="density" aria-label="Density" /></div>
    <div class="flex w-[358px] flex-col" data-test="catalog">
      <LpCatalogItem data-test="cat-via" title="ViaVersion" byline="ViaVersion team and contributors" summary="Lets newer clients join older servers." :stats="[{ icon: 'lucide:download', value: 1840000, label: '{count} installs' }]" :tags="['protocol', 'compat']" />
      <LpCatalogItem data-test="cat-long" title="Simple Voice Chat Proximity Addon" byline="henkelmax" summary="Talk to players near you." />
      <LpCatalogItem data-test="cat-two" :lines="2" title="Simple Voice Chat Proximity Addon Extended Edition" byline="henkelmax" summary="Talk to players near you." />
    </div>
  </div>
</template>
