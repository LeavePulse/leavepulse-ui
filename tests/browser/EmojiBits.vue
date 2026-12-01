<script setup lang="ts">
import { ref } from "vue"
import { LpEmojiPicker, type EmojiSet } from "../../src"

const pix = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'><rect width='8' height='8' fill='red'/></svg>"
const sets = ref<EmojiSet[]>([
  {
    id: "standard",
    label: "Standard",
    items: [
      { id: "👍", char: "👍", label: "thumbs up", keywords: ["like"] },
      { id: "❤️", char: "❤️", label: "red heart" },
      { id: "😂", char: "😂", label: "tears of joy" },
      { id: "🎉", char: "🎉", label: "party popper", keywords: ["tada"] },
      { id: "🔥", char: "🔥", label: "fire" },
    ],
  },
  { id: "server", label: "Server", items: [{ id: "blob", url: pix, label: ":party_blob:" }, { id: "locked", url: pix, label: ":locked_one:", disabled: true }] },
  { id: "later", label: "Later" },
])
const tab = ref("standard")
const log = ref<string[]>([])
</script>

<template>
  <div class="p-6">
    <button type="button" data-testid="before">before</button>
    <LpEmojiPicker v-model:set="tab" :sets="sets" :columns="4" @pick="(e, how) => log.push(e.id + (how.keep ? '+' : ''))" />
    <p data-testid="log">{{ log.join(",") }}</p>
  </div>
</template>
