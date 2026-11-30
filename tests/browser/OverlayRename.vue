<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpInput, LpModal } from "../../src"

const props = defineProps<{ open?: boolean; name?: string }>()
const emit = defineEmits<{ (e: "update:open", value: boolean): void; (e: "close", value: string): void }>()
const draft = ref(props.name ?? "")
</script>

<template>
  <LpModal :open="open" title="Rename" class="w-[30rem]" @update:open="emit('update:open', $event)">
    <LpInput v-model="draft" aria-label="Name" />
    <template #footer>
      <LpButton :feedback="false" @click="emit('close', draft)">Save name</LpButton>
    </template>
  </LpModal>
</template>
