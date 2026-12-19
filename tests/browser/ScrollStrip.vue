<script setup lang="ts">
import { ref } from "vue"
import { LpScrollStrip, LpTabs, useDragDrop } from "../../src"

const clicked = ref<string[]>([])
const items = Array.from({ length: 24 }, (_, i) => `Branch ${i + 1}`)
const tab = ref(new URLSearchParams(location.search).get("tab") ?? "t1")
const allTabs = Array.from({ length: 12 }, (_, i) => ({ value: `t${i + 1}`, label: `Section ${i + 1}` }))
const held = ref(Array.from({ length: 16 }, (_, i) => `Card ${i + 1}`))
const heldRoot = ref<HTMLElement | null>(null)
useDragDrop({
  root: heldRoot,
  hold: true,
  onDrop: (item, _zone, _from, { before }) => {
    const rest = held.value.filter((card) => card !== item)
    const at = before === null ? rest.length : rest.indexOf(before)
    held.value = [...rest.slice(0, at), item, ...rest.slice(at)]
  },
})
const stretched = ref(true)
const late = new URLSearchParams(location.search).has("late")
const tabs = ref(late ? [] : allTabs)
if (late) setTimeout(() => { tabs.value = allTabs }, 600)
</script>

<template>
  <div class="flex flex-col gap-6 p-4">
    <div class="h-[40vh]" />
    <div data-testid="strip">
    <LpScrollStrip class="w-80 rounded-control border border-line" content-class="gap-2 p-2" aria-label="Branches">
      <button
        v-for="item in items"
        :key="item"
        type="button"
        class="shrink-0 rounded-full border border-line px-3 py-1 text-sm"
        @click="clicked.push(item)"
      >
        {{ item }}
      </button>
    </LpScrollStrip>
    </div>
    <p data-testid="clicked">{{ clicked.join(",") }}</p>
    <div data-testid="reorder">
    <LpScrollStrip class="w-80 rounded-control border border-line" content-class="gap-2 p-2" aria-label="Cards">
      <span
        v-for="item in items"
        :key="item"
        draggable="true"
        class="shrink-0 rounded-full border border-line px-3 py-1 text-sm"
      >
        {{ item }}
      </span>
    </LpScrollStrip>
    </div>
    <div ref="heldRoot" data-testid="held">
    <LpScrollStrip class="w-80 rounded-control border border-line" content-class="gap-2 p-2" data-drop-zone="row" data-drop-sort="x" aria-label="Held cards">
      <span
        v-for="card in held"
        :key="card"
        :data-drag-key="card"
        class="shrink-0 rounded-full border border-line px-3 py-1 text-sm"
      >
        {{ card }}
      </span>
    </LpScrollStrip>
    </div>
    <p data-testid="held-order">{{ held.join(",") }}</p>
    <div class="w-72" data-testid="tabs">
      <LpTabs v-model="tab" :items="tabs" />
    </div>
    <p data-testid="tab">{{ tab }}</p>
    <div data-testid="settle">
    <LpScrollStrip class="w-80 rounded-control border border-line" content-class="gap-2 p-2" aria-label="Settling">
      <span class="relative shrink-0 rounded-full border border-line px-3 py-1 text-sm">
        Only
        <span
          class="absolute left-0 top-0 h-1 bg-brand transition-[width] duration-200"
          :style="{ width: stretched ? '40rem' : '2rem' }"
          data-testid="settle-bar"
        />
      </span>
    </LpScrollStrip>
    </div>
    <div data-testid="snapping">
    <LpScrollStrip class="w-80 rounded-control border border-line" content-class="snap-x snap-mandatory gap-2 p-2" aria-label="Snapping">
      <span v-for="item in items" :key="item" class="w-24 shrink-0 snap-start rounded-full border border-line px-3 py-1 text-sm">{{ item }}</span>
    </LpScrollStrip>
    </div>
    <button type="button" data-testid="settle-shrink" @click="stretched = false">Shrink</button>
    <button type="button" data-testid="pick-last" @click="tab = 't12'">Pick last</button>
    <div class="h-[150vh]" />
  </div>
</template>
