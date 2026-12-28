<script setup lang="ts">
import { LpButton, LpCard, LpDataList, LpIcon, LpStat, LpStatGroup, LpTimeline } from "../../src"
defineProps<{ server: string; price: string; pay: string }>()
</script>

<template>
  <main class="bg-surface px-3 py-6 text-sm text-ink sm:py-10">
    <LpCard class="mx-auto max-w-[560px] p-5 sm:p-8">
      <div class="flex flex-col gap-5">
        <div class="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent"><LpIcon name="lucide:credit-card" :size="22" /></div>
        <div class="flex flex-col gap-1">
          <p class="text-muted">{{ server }}</p>
          <h1 class="text-xl font-semibold leading-7">The payment did not go through</h1>
          <p class="text-[15px] leading-6">The bank declined the card ending in 0000. The server works as usual.</p>
        </div>
        <LpStatGroup surface="none" :columns="2">
          <LpStat label="To pay" :value="price" />
          <LpStat label="Works until" value="2 February" />
        </LpStatGroup>
        <LpButton :href="pay" variant="solid" size="lg" class="w-full">Pay {{ price }}</LpButton>
        <LpTimeline
          :items="[
            { id: 1, title: '28 January', description: 'We try the card again', tone: 'brand' },
            { id: 2, title: '2 February', description: 'The server stops, its files stay available', tone: 'neutral' },
          ]"
        />
        <LpDataList divided :items="[{ label: 'Paid until', value: '26 January' }, { label: 'Card', value: '•• 0000' }]" />
      </div>
    </LpCard>
  </main>
</template>
