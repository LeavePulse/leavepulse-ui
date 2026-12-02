<script setup lang="ts">
import { ref, reactive } from "vue"
import type { JSONContent } from "@tiptap/core"
import { attachmentsPlugin, LpRichEditor, textPlugin } from "../../src/editor"

const doc = ref<JSONContent>({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello world" }] }] })
const files = ref<File[]>([])
const rejected = ref<string[]>([])
// Kept in reactive state, as apps and the preview do: the plugins then reach the editor through Vue's proxies.
const state = reactive({ plugins: [textPlugin(), attachmentsPlugin({ accept: "image/*,.txt" })] })
const field = ref<InstanceType<typeof LpRichEditor> | null>(null)
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <LpRichEditor
      ref="field"
      v-model="doc"
      v-model:files="files"
      variant="field"
      :plugins="state.plugins"
      :max-rows="6"
      placeholder="Message"
      @rejected="(r) => rejected.push(...r.map((x) => `${x.file.name}:${x.cause}`))"
    />
    <p data-testid="files">{{ files.map((f) => f.name).join(",") }}</p>
    <p data-testid="rejected">{{ rejected.join(",") }}</p>
    <button type="button" data-testid="clear" @click="files = []">Clear files</button>
    <button type="button" data-testid="text" @click="($event.target as HTMLElement).dataset.text = field?.plainText()">Text</button>
  </div>
</template>
