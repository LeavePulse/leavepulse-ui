<script setup lang="ts">
import { ref } from "vue"
import { LpBarList, LpCategoryBar, LpChart, LpDelta, LpSparkline } from "../../src"

const picked = ref("")
</script>

<template>
  <div class="flex w-[40rem] flex-col gap-6 p-6">
    <LpChart
      type="bar"
      :animate="false"
      :series="[{ name: 'Players', type: 'bar', data: [3, 5, 8] }, { name: 'TPS', type: 'line', axis: 'right', data: [20, 19, 17] }]"
      :labels="['a', 'b', 'c']"
      data-testid="combo"
    />
    <LpChart
      type="bar"
      stacked
      :animate="false"
      :series="[{ name: 'A', type: 'bar', data: [10, 30, 20] }, { name: 'B', type: 'bar', data: [10, 30, 20] }, { name: 'TPS', type: 'line', axis: 'right', data: [20, 18, 19] }]"
      :labels="['a', 'b', 'c']"
      data-testid="stacked-combo"
    />
    <LpBarList :items="[{ name: 'Small', value: 1 }, { name: 'Big', value: 10 }, { name: 'Mid', value: 5 }]" :limit="2" @select="(i) => (picked = i.name)" />
    <LpBarList
      data-testid="lined"
      look="line"
      rank
      share
      :columns="2"
      :items="[{ name: 'Mira', value: 20, avatar: true, hint: '8 guests on average' }, { name: 'Lex', value: 10, avatar: true, identicon: 'lex' }, { name: 'Oren', value: 6 }, { name: 'Ivo', value: 4 }]"
      @select="(i) => (picked = i.name)"
    />
    <div style="width: 260px">
      <LpBarList data-testid="lined-narrow" look="line" :columns="3" :limit="1" :items="[{ name: 'A rather long name that has to be cut', value: 2, avatar: true }, { name: 'B', value: 1 }]" />
    </div>
    <p data-testid="picked">{{ picked }}</p>
    <LpCategoryBar :value="17" :bands="[{ to: 12, tone: 'danger', label: 'lagging' }, { to: 18, tone: 'warning', label: 'strained' }, { to: 20, tone: 'success', label: 'healthy' }]" label="TPS" />
    <LpDelta :value="-30" suffix=" ms" invert data-testid="delta-good" />
    <LpDelta :value="5" invert data-testid="delta-bad" />
    <LpSparkline :data="[0, 2, null, 4]" bars :animate="false" aria-label="Crashes" />
    <div data-testid="fluid-box" style="width: 300px">
      <LpSparkline :data="[1, 3, 2, 5, 4]" width="full" :height="30" show-last :animate="false" aria-label="Fluid" />
    </div>
  </div>
</template>
