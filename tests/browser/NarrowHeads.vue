<script setup lang="ts">
import { LpButton, LpCatalogItem, LpPage, LpSection } from "../../src"
</script>

<template>
  <div class="flex flex-col gap-8 p-4">
    <div v-for="width in [260, 720]" :key="width" :data-testid="`box-${width}`" :style="{ width: `${width}px` }">
      <LpSection title="Payment methods" description="Cards and accounts this workspace pays with.">
        <template #actions>
          <LpButton size="sm">Export everything</LpButton>
          <LpButton size="sm">Add a card</LpButton>
        </template>
      </LpSection>
      <LpPage title="Keycards">
        <template #actions><LpButton>Request a new key</LpButton></template>
        <p>Body</p>
      </LpPage>
      <LpCatalogItem title="Error Lens" summary="Shows diagnostics inline, at the end of the line they belong to.">
        <template #actions><LpButton size="sm">Install extension</LpButton></template>
      </LpCatalogItem>
    </div>
  </div>
</template>
