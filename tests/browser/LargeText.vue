<script setup lang="ts">
import { ref } from "vue"
import LpBottomNav from "../../src/components/LpBottomNav.vue"
import LpSegmented from "../../src/components/LpSegmented.vue"
import LpTabs from "../../src/components/LpTabs.vue"

const query = new URLSearchParams(location.search)
const growth = Number(query.get("grow") ?? 1)
document.documentElement.style.fontSize = `${growth * 100}%`

/* An Android web view grows px text as well; a label sized in rem here stands for it. */
const ui = query.has("root") ? undefined : { item: "text-[0.6875rem]" }
const pages = [
  { id: "home", label: "Головна", icon: "lucide:house" },
  { id: "stats", label: "Статистика", icon: "lucide:chart-column" },
  { id: "apps", label: "Програми", icon: "lucide:layout-grid" },
  { id: "settings", label: "Налаштування", icon: "lucide:settings" },
]
const page = ref("stats")
const pick = ref("own")
const area = ref("apps")
const choices = [{ value: "auto", label: "Автоматично" }, { value: "own", label: "Вибрати самому" }]
const areas = [{ value: "all", label: "Усе" }, { value: "apps", label: "Програми" }, { value: "sites", label: "Сайти" }]
const iconed = areas.map((option) => ({ ...option, icon: "lucide:globe" }))
</script>

<template>
  <div class="grid gap-6 p-4" data-test="bars">
    <LpSegmented v-model="pick" :options="choices" aria-label="Choice" block data-test="choice" />
    <LpSegmented v-model="area" :options="areas" aria-label="Area" data-test="area" />
    <LpSegmented v-model="area" :options="iconed" aria-label="Iconed" data-test="iconed" />
  </div>
  <LpBottomNav v-model="page" :items="pages" :ui="ui" pill="slide" label="Slide" data-test="slide" @select="page = $event.id" />
  <LpBottomNav v-model="page" :items="pages" pill="jelly" label="Jelly" data-test="jelly" @select="page = $event.id" />
  <LpTabs v-model="page" variant="bottom" :items="pages.map((item) => ({ value: item.id, label: item.label, icon: item.icon }))" :ui="ui && { trigger: ui.item }" data-test="tabs" />
</template>
