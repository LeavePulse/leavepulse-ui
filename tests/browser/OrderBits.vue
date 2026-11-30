<script setup lang="ts">
import { ref } from "vue"
import { LpSortableList, LpSplitPane } from "../../src"

const steps = ref(["Build", "Test", "Deploy", "Notify"])
const split = ref(40)
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div class="w-72">
      <LpSortableList v-model="steps" :item-label="(s) => s">
        <template #default="{ item }"><span>{{ item }}</span></template>
      </LpSortableList>
    </div>
    <p data-testid="order">{{ steps.join(",") }}</p>
    <LpSplitPane v-model="split" :min="20" :max="80" collapsible class="h-40 w-[600px] border border-line">
      <template #start><div class="p-2">Left</div></template>
      <template #end><div class="p-2">Right</div></template>
    </LpSplitPane>
    <p data-testid="split">{{ split }}</p>
  </div>
</template>
