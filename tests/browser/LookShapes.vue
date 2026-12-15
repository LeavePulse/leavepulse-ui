<script setup lang="ts">
import { ref } from "vue"
import {
  applyTheme,
  defineTheme,
  graphiteLook,
  graphiteTheme,
  LpButton,
  LpInput,
  LpInsight,
  LpSegmented,
  LpSelect,
  LpTabs,
  paperTheme,
  provideLpConfig,
  softLook,
  STUDIO_CORNERS,
} from "../../src"

const params = new URLSearchParams(location.search)
const soft = params.get("look") === "soft"
const look = soft ? softLook : graphiteLook
const corners = params.get("corners") === "sharp" ? STUDIO_CORNERS.sharp : STUDIO_CORNERS.default
applyTheme(defineTheme(soft ? paperTheme : graphiteTheme, { shape: corners }))
provideLpConfig({ look })

const search = ref("")
const scope = ref("all")
const period = ref("week")
const tab = ref("overview")
</script>

<template>
  <div :data-lp-shape="look.shape" class="flex flex-col gap-6 p-8" data-testid="shapes">
    <div class="flex items-center gap-3">
      <LpInput v-model="search" type="search" placeholder="Search" class="w-56" data-testid="input" />
      <LpSelect v-model="scope" :options="[{ value: 'all', label: 'All' }, { value: 'tracked', label: 'Counted' }]" aria-label="Scope" class="w-40" data-testid="select" />
      <LpButton data-testid="button">Remind</LpButton>
      <LpSegmented v-model="period" :options="[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]" data-testid="segmented" />
    </div>
    <LpTabs v-model="tab" :items="[{ value: 'overview', label: 'Overview' }, { value: 'activity', label: 'Activity' }]" data-testid="tabs" />
    <LpInsight icon="lucide:sparkles" title="Coverage is thin after midnight" data-testid="insight" />
  </div>
</template>
