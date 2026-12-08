<script setup lang="ts">
import { ref } from "vue"
import { LpContextMenu, useDragDrop } from "../../src"

const root = ref<HTMLElement | null>(null)
const places = ref<Record<string, string[]>>({ a: ["u1"], b: [] })
const log = ref<string[]>([])
const menu = ref(false)
const items = [{ label: "Card", onSelect: () => undefined }]
const dnd = useDragDrop({
  root,
  onDrop: (item, zone, from) => {
    log.value = [...log.value, `${item}:${from}>${zone}`]
    if (from) places.value[from] = places.value[from]!.filter((u) => u !== item)
    places.value[zone] = [...places.value[zone]!, item]
  },
})
</script>

<template>
  <main ref="root" class="grid grid-cols-2 gap-8 p-6">
    <section v-for="(list, zone) in places" :key="zone" :data-drop-zone="zone" :data-testid="`zone-${zone}`" class="flex min-h-40 flex-col gap-2 rounded border p-2">
      <LpContextMenu v-for="u in list" :key="u" :items="items" @update:open="(open: boolean) => (menu = menu || open)">
        <div :data-drag-key="u" :data-testid="`item-${u}`" class="rounded border px-2 py-3">{{ u }}</div>
      </LpContextMenu>
    </section>
    <p data-testid="log">{{ log.join(",") || "none" }}</p>
    <p data-testid="menu">{{ menu ? "menu" : "no-menu" }}</p>
    <p data-testid="state">{{ dnd.dragging.value ?? "idle" }}</p>
  </main>
</template>
