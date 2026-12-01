<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpHoverCard, LpTimeScrubber, LpTooltip, LpTooltipProvider } from "../../src"

const at = ref("09:00")
const people = ["Ada", "Grace", "Linus"]
</script>

<template>
  <div class="flex flex-col gap-8 p-6">
    <button type="button" data-testid="before">before</button>
    <LpTimeScrubber v-model="at" class="w-[400px]" :step="15" />
    <p data-testid="at">{{ at }}</p>

    <LpTooltipProvider :delay="400">
      <div class="flex gap-6" data-testid="toolbar">
        <LpTooltip content="Bold" label><LpButton variant="ghost" size="sm">B</LpButton></LpTooltip>
        <LpTooltip content="Italic" label><LpButton variant="ghost" size="sm">I</LpButton></LpTooltip>
        <LpTooltip content="Underline" label><LpButton variant="ghost" size="sm">U</LpButton></LpTooltip>
      </div>
      <div class="mt-24 flex gap-10">
        <LpHoverCard v-for="p in people" :key="p" :open-delay="400">
          <template #trigger><a :href="`#${p}`" :data-testid="`face-${p}`" @click.prevent>{{ p }}</a></template>
          <div :data-testid="`card-${p}`">Profile of {{ p }}</div>
        </LpHoverCard>
      </div>
    </LpTooltipProvider>
  </div>
</template>
