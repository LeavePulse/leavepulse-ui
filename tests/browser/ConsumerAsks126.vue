<script setup lang="ts">
import { ref } from "vue"
import { LpBadge, LpBottomNav, LpInsight, LpObjectRow, LpPersonRow, LpProgress } from "../../src"

const LONG = "Очень длинная строка о сервере: регион, версия, число игроков, владелец и время последнего перезапуска"
const pages = [
  { id: "home", label: "Главная", icon: "lucide:house" },
  { id: "servers", label: "Серверы", icon: "lucide:server" },
  { id: "apps", label: "Приложения", icon: "lucide:layout-grid" },
  { id: "stats", label: "Статистика", icon: "lucide:chart-line" },
  { id: "settings", label: "Настройки", icon: "lucide:settings" },
]
const slide = ref("settings")
const jelly = ref("settings")
</script>

<template>
  <div class="flex flex-col gap-4 bg-surface p-4 text-ink">
    <div class="w-[22rem]">
      <LpObjectRow data-test="badge-row" icon="lucide:server" title="Survival" value="12 / 20">
        <template #sub><LpBadge data-test="badge" tone="warning">перегружен</LpBadge></template>
      </LpObjectRow>
      <LpObjectRow data-test="bar-row" icon="lucide:cpu" title="CPU" value="72%">
        <template #sub>
          <div class="flex items-center gap-2" data-test="bar-line">
            <LpProgress class="flex-1" :value="72" data-test="bar" />
            <span>72%</span>
          </div>
        </template>
      </LpObjectRow>
      <LpObjectRow data-test="plain-row" icon="lucide:server" :title="LONG" :sub="LONG" />
      <LpObjectRow data-test="two-row" icon="lucide:server" :title="LONG" :sub="LONG" :lines="2" />
      <LpPersonRow data-test="two-person" :name="`Мира Лейн, ${LONG}`" :handle="LONG" :lines="2" />
    </div>
    <div class="flex flex-col items-start gap-4">
      <LpInsight v-for="width in [300, 220]" :key="width" :style="{ width: `${width}px` }" :data-test="`insight-${width}`" icon="lucide:clock-alert" tone="warning" title="2 ч 10 мин до нормы недели" detail="Лучшее окно: сегодня с 20:00" action="Напомнить" />
    </div>
    <LpInsight class="w-[40rem] max-w-none shrink-0" data-test="insight-wide" icon="lucide:clock-alert" tone="warning" title="2 ч 10 мин до нормы недели" detail="Лучшее окно: сегодня с 20:00" action="Напомнить" />
    <div class="w-[390px]">
      <LpBottomNav v-model="slide" data-test="slide-nav" pill="slide" :items="pages" @select="(item) => (slide = item.id)" />
    </div>
    <div class="w-[390px]">
      <LpBottomNav v-model="jelly" data-test="jelly-nav" pill="jelly" :items="pages" @select="(item) => (jelly = item.id)" />
    </div>
  </div>
</template>
