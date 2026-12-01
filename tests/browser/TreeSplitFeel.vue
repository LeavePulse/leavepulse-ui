<script setup lang="ts">
import { ref } from "vue"
import { LpFileTree, LpSplitPane, type FileNode } from "../../src"

const params = new URLSearchParams(location.search)
const part = params.get("part") ?? "tree"
const indent = params.has("indent") ? Number(params.get("indent")) : undefined

const nodes: FileNode[] = [
  {
    id: "src",
    name: "src",
    kind: "dir",
    children: [
      { id: "src/a.ts", name: "a.ts", kind: "file" },
      { id: "src/b.ts", name: "b.ts", kind: "file" },
      { id: "src/lib", name: "lib", kind: "dir", children: [{ id: "src/lib/c.ts", name: "c.ts", kind: "file" }] },
    ],
  },
  { id: "docs", name: "docs", kind: "dir", children: [{ id: "docs/guide.md", name: "guide.md", kind: "file" }] },
  { id: "readme.md", name: "readme.md", kind: "file" },
]
const selected = ref("")
const expanded = ref<string[]>(["src", "docs"])
const split = ref(40)

// `part=big`: one closed folder of `n` files (default 1000), for the frame budget of opening it.
const bigCount = Number(params.get("n") ?? 1000)
const big: FileNode[] = [
  {
    id: "big",
    name: "big",
    kind: "dir",
    children: Array.from({ length: bigCount }, (_, i) => ({ id: `big/${i}`, name: `file-${String(i).padStart(4, "0")}.txt`, kind: "file" as const, size: 1000 + i })),
  },
  { id: "after", name: "after.md", kind: "file" },
]
const bigSelected = ref("after")
const bigChecked = ref<string[]>([])
const bigSelection = ref<string[]>([])
const bigExpanded = ref<string[]>(params.has("open") ? ["big"] : [])
</script>

<template>
  <main class="flex flex-col gap-4 p-4">
    <template v-if="part === 'tree'">
      <div class="h-96 w-80">
        <LpFileTree v-model:selected="selected" v-model:expanded="expanded" :nodes="nodes" :indent="indent" aria-label="Files" />
      </div>
      <output aria-label="Selected">{{ selected }}</output>
    </template>
    <template v-else-if="part === 'big'">
      <div class="h-96 w-80">
        <LpFileTree
          v-model:selected="bigSelected"
          v-model:expanded="bigExpanded"
          v-model:checked="bigChecked"
          v-model:selection="bigSelection"
          :nodes="big"
          :checkable="params.has('checkable')"
          :multiple="params.has('multiple')"
          :movable="params.has('multiple')"
          :virtual="params.has('virtual')"
          show-size
          aria-label="Big"
        />
      </div>
      <output aria-label="Checked">{{ bigChecked.filter((id) => id.startsWith("big/")).length }}:{{ bigChecked.includes("big") ? "all" : "" }}</output>
      <output aria-label="Picked">{{ bigSelection.join(",") }}</output>
    </template>
    <template v-else>
      <LpSplitPane v-model="split" :min="20" :max="80" collapsible class="h-40 w-[600px] border border-line">
        <template #start><div class="p-2">Left</div></template>
        <template #end><div class="p-2">Right</div></template>
      </LpSplitPane>
      <output aria-label="Split">{{ split }}</output>
    </template>
  </main>
</template>
