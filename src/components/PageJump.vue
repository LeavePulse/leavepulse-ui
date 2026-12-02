<script setup lang="ts">
/*
 * LpPagination's "Go to page…": a small popover over the pager with a number
 * field and a Go button, loaded the first time it is asked for from the
 * pager's right-click menu. Enter or Go goes there; Escape or a click away
 * closes it; focus comes back to the page the pager is on.
 */
import { ref, watch } from "vue"
import LpButton from "./LpButton.vue"
import LpNumberField from "./LpNumberField.vue"
import LpPopover from "./LpPopover.vue"

const props = defineProps<{ page: number; count: number; label: string; go: string }>()
const emit = defineEmits<{ go: [page: number]; restore: [] }>()
const open = defineModel<boolean>("open", { default: false })

const value = ref<number | null>(props.page)
watch(open, (now) => {
  if (now) value.value = props.page
})

function submit() {
  if (value.value != null && Number.isFinite(value.value)) emit("go", Math.round(value.value))
  open.value = false
}
</script>

<template>
  <LpPopover v-model:open="open" side="top" align="center" :aria-label="label">
    <template #trigger>
      <!-- The popover stands over the whole pager. reka hands focus back here as it closes; the pager moves it on to its current page. -->
      <span tabindex="-1" aria-hidden="true" data-lp-page-jump class="pointer-events-none absolute inset-0 outline-none" @focus="emit('restore')" />
    </template>
    <form class="flex items-center gap-2" @submit.prevent="submit">
      <span class="text-sm text-muted" aria-hidden="true">{{ label }}</span>
      <LpNumberField v-model="value" :min="1" :max="count" :steppers="false" :menu="false" :aria-label="label" class="w-24" />
      <LpButton type="submit" size="sm">{{ go }}</LpButton>
    </form>
  </LpPopover>
</template>
