<script setup lang="ts">
import { ref } from "vue"
import { LpFileTree, type FileNode } from "../../src"
const files = (prefix: string, count: number): FileNode[] => Array.from({ length: count }, (_, i) => ({ id: `${prefix}/${i}`, name: `${prefix}-${i}.zip`, kind: "file" }))
const nodes: FileNode[] = [
  { id: "packs", name: "packs", kind: "dir", children: [{ id: "packs/deep", name: "deep", kind: "dir", children: files("deep", 3) }, ...files("pack", 220)] },
  { id: "readme", name: "readme.md", kind: "file" },
]
const picked = ref<string>()
const drawn = { rows: 0 }
Object.assign(window, { drawn })
const count = (name: string) => (drawn.rows++, name)
</script>
<template>
  <div style="width: 420px; height: 480px; overflow: auto">
    <LpFileTree :selected="picked" @select="(node) => (picked = node.id)" :nodes="nodes" aria-label="Files"><template #row="{ node }">{{ count(node.name) }}</template></LpFileTree>
  </div>
</template>
