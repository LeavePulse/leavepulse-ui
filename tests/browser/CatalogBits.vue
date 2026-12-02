<script setup lang="ts">
import { computed, ref } from "vue"
import LpCatalogItem from "../../src/components/LpCatalogItem.vue"
import LpResultList from "../../src/components/LpResultList.vue"
import { demoExtensions } from "../../preview/playground/support/catalog"

const query = ref("")
const shown = ref(6)
const picked = ref(new Set<string>())
const log = ref("")
const matches = computed(() => demoExtensions.filter((e) => e.title.toLowerCase().includes(query.value.toLowerCase())))
function toggle(id: string, next: boolean) {
  const s = new Set(picked.value)
  if (next) s.add(id)
  else s.delete(id)
  picked.value = s
  log.value = `${next ? "add" : "remove"} ${id}`
}
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4 p-6">
    <output data-testid="query">{{ query }}</output>
    <output data-testid="log">{{ log }}</output>
    <LpResultList
      v-model:query="query"
      data-testid="results"
      :items="matches.slice(0, shown)"
      :item-key="(e) => e.id"
      :has-more="shown < matches.length"
      :debounce="50"
      @load-more="shown += 6; log = 'more'"
    >
      <template #item="{ item, tabindex }">
        <LpCatalogItem
          :tabindex="tabindex"
          :title="item.title"
          :byline="item.author"
          :summary="item.summary"
          :stats="[{ icon: 'lucide:download', value: item.installs, label: '{count} installs' }]"
          :tags="item.tags"
          :unavailable="item.unavailable"
          :selected="picked.has(item.id)"
          @toggle="(next) => toggle(item.id, next)"
          @open="log = 'open ' + item.id"
        />
      </template>
    </LpResultList>
  </div>
</template>
