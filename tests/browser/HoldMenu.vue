<script setup lang="ts">
import { LpContextMenu } from "../../src"

const items = [{ label: "Copy name", onSelect: () => undefined }]
</script>

<template>
  <main class="flex flex-col gap-4 p-6">
    <LpContextMenu :items="items">
      <div id="held" class="rounded border p-3">A nickname to hold <input id="inside" aria-label="Inside" class="border" /></div>
    </LpContextMenu>
  </main>
</template>
