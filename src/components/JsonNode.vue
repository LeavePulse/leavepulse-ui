<script setup lang="ts">
/* One key/value of LpJsonView, recursing into objects and arrays. */
import { computed, ref } from "vue"
import LpIcon from "./LpIcon.vue"

defineOptions({ name: "JsonNode" })
const props = defineProps<{
  name?: string | number
  value: unknown
  path: string
  depth: number
  expandDepth: number
  countLabel: (value: unknown[] | object) => string
  copyLabel: string
}>()
const emit = defineEmits<{ (e: "copy", path: string): void }>()

const isArray = computed(() => Array.isArray(props.value))
const isBranch = computed(() => props.value !== null && typeof props.value === "object")
const entries = computed(() =>
  isArray.value ? (props.value as unknown[]).map((v, i) => [i, v] as const) : Object.entries(props.value as object),
)
const open = ref(props.depth < props.expandDepth)
const childPath = (key: string | number) =>
  typeof key === "number" ? `${props.path}[${key}]` : /^[A-Za-z_$][\w$]*$/.test(key) ? `${props.path}${props.path ? "." : ""}${key}` : `${props.path}["${key}"]`

const tone = computed(() => {
  const v = props.value
  if (typeof v === "string") return "text-action"
  if (typeof v === "number") return "text-brand"
  if (typeof v === "boolean") return "text-accent"
  return "text-muted"
})
const literal = computed(() => (typeof props.value === "string" ? JSON.stringify(props.value) : String(props.value)))
</script>

<template>
  <li role="treeitem" :aria-expanded="isBranch ? (open ? 'true' : 'false') : undefined" class="group/json list-none" :data-path="path">
    <div class="flex min-h-6 items-center gap-1 rounded-inner pe-1 hover:bg-ink/[0.04]">
      <button
        v-if="isBranch"
        type="button"
        tabindex="-1"
        class="grid size-4 shrink-0 place-items-center text-muted"
        aria-hidden="true"
        @click="open = !open"
      >
        <LpIcon name="lucide:chevron-right" :size="12" class="transition-transform duration-[var(--duration-fast)]" :class="open ? 'rotate-90' : ''" />
      </button>
      <span v-else class="w-4 shrink-0" />
      <span v-if="name !== undefined" class="shrink-0 cursor-default" :class="typeof name === 'number' ? 'text-muted' : 'text-ink'" @click="isBranch && (open = !open)">{{ typeof name === "number" ? name : `"${name}"` }}<span class="text-muted">:</span></span>
      <template v-if="isBranch">
        <span class="text-muted">{{ isArray ? "[" : "{" }}</span>
        <span v-if="!open" class="text-muted">… {{ isArray ? "]" : "}" }} <span class="text-[10px]">{{ countLabel(value as object) }}</span></span>
      </template>
      <span v-else class="min-w-0 break-all" :class="tone">{{ literal }}</span>
      <button
        type="button"
        class="ms-auto grid size-5 shrink-0 place-items-center rounded-inner text-muted opacity-0 outline-none transition-opacity hover:text-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/json:opacity-100"
        :aria-label="`${copyLabel}: ${path || '$'}`"
        :title="path || '$'"
        @click.stop="emit('copy', path)"
      >
        <LpIcon name="lucide:copy" :size="11" />
      </button>
    </div>
    <ul v-if="isBranch && open" role="group" class="ms-2 border-s border-line ps-2">
      <JsonNode
        v-for="[key, child] in entries"
        :key="key"
        :name="key"
        :value="child"
        :path="childPath(key)"
        :depth="depth + 1"
        :expand-depth="expandDepth"
        :count-label="countLabel"
        :copy-label="copyLabel"
        @copy="emit('copy', $event)"
      />
    </ul>
    <div v-if="isBranch && open" class="ms-5 text-muted" aria-hidden="true">{{ isArray ? "]" : "}" }}</div>
  </li>
</template>
