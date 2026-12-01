<script setup lang="ts">
/*
 * Props, events and slots of a component, straight from its types. The doc
 * comment on a prop is its description, so the table says what the source
 * says and nothing goes stale.
 */
import { computed, ref, watch } from "vue"
import { LpBadge, LpEmptyState, LpSwap, LpTable, LpTabs } from "../../src"
import { meta } from "./meta"

const props = defineProps<{ name: string }>()

const api = computed(() => meta[props.name])
/*
 * Props without the plumbing every component shares: the palette hook, and
 * `ui`, which the Parts tab shows as what it is (a list of parts).
 */
const HIDDEN = new Set(["palette", "ui"])
const shownProps = computed(() => (api.value?.props ?? []).filter((p) => !HIDDEN.has(p.name)))
const tabs = computed(() => {
  const a = api.value
  if (!a) return []
  return [
    { value: "props", label: "Props", badge: shownProps.value.length },
    ...(a.events.length ? [{ value: "events", label: "Events", badge: a.events.length }] : []),
    ...(a.slots.length ? [{ value: "slots", label: "Slots", badge: a.slots.length }] : []),
    ...(a.ui ? [{ value: "parts", label: "Parts", badge: a.ui.parts.length }] : []),
  ]
})
const tab = ref("props")
watch(() => props.name, () => (tab.value = "props"))
const clean = (type: string) => type.replace(/\s*\|\s*undefined/g, "")

const PROP_COLUMNS = [
  { key: "name", label: "Prop", width: "300px" },
  { key: "type", label: "Type" },
  { key: "default", label: "Default", width: "130px" },
]
/* `hoverTime` → `hover-time`: how the part is spelt in `data-part`. */
const kebab = (part: string) => part.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const marker = computed(() => `data-lp-${props.name.replace(/^Lp/, "").replace(/[A-Z]/g, (c, i) => (i ? "-" : "") + c.toLowerCase())}`)
const partExample = computed(() => {
  const ui = api.value?.ui
  if (!ui) return ""
  const part = ui.parts.find((p) => p !== "root") ?? "root"
  return [
    `<${props.name} :ui="{ ${part}: 'rounded-pill bg-brand/15' }" />`,
    `lpConfig({ ui: { ${ui.key ?? "…"}: { ${part}: "rounded-pill" } } })`,
    `[${marker.value}] [data-part="${kebab(part)}"] { … }`,
  ].join("\n")
})

/* The `ui` prop's own description says what each part is: shown under the list instead of in the props table. */
const uiNote = computed(() => api.value?.props.find((p) => p.name === "ui")?.description)

const EVENT_COLUMNS = [
  { key: "name", label: "Name", width: "180px" },
  { key: "type", label: "Payload" },
]
</script>

<template>
  <div v-if="api" class="flex flex-col gap-4">
    <LpTabs v-model="tab" :items="tabs" variant="underline" label="API" />
    <!-- One panel at a time, crossfading while the box eases to the new height. -->
    <LpSwap :swap-key="`${name}:${tab}`">
    <LpTable v-if="tab === 'props' && shownProps.length" :columns="PROP_COLUMNS" :rows="shownProps" row-key="name" density="compact">
      <template #cell-name="{ row }">
        <span class="flex flex-col gap-1">
          <span class="flex items-center gap-1.5 font-mono text-xs text-ink">{{ row.name }}<LpBadge v-if="row.required" tone="danger" size="sm">required</LpBadge></span>
          <span v-if="row.description" class="text-xs text-muted">{{ row.description }}</span>
        </span>
      </template>
      <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ clean(String(row.type)) }}</code></template>
      <template #cell-default="{ row }"><code class="font-mono text-xs text-muted">{{ row.default ?? "—" }}</code></template>
    </LpTable>
    <p v-else-if="tab === 'props'" class="text-sm text-muted">No props of its own.</p>
    <LpTable v-else-if="tab === 'events'" :columns="EVENT_COLUMNS" :rows="api.events" row-key="name" density="compact">
      <template #cell-name="{ row }">
        <span class="flex flex-col gap-1">
          <span class="font-mono text-xs text-ink">{{ row.name }}</span>
          <span v-if="row.description" class="text-xs text-muted">{{ row.description }}</span>
        </span>
      </template>
      <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ row.type }}</code></template>
    </LpTable>
    <LpTable v-else-if="tab === 'slots'" :columns="EVENT_COLUMNS" :rows="api.slots" row-key="name" density="compact">
      <template #cell-name="{ row }"><span class="font-mono text-xs text-ink">#{{ row.name }}</span></template>
      <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ row.type }}</code></template>
    </LpTable>
    <section v-else-if="tab === 'parts' && api.ui" class="flex flex-col gap-3" data-testid="api-parts">
      <p class="max-w-prose text-sm text-muted">
        Restyle any of them: one instance with the <code class="text-ink">ui</code> prop, the whole app with
        <code class="text-ink">lpConfig</code>, or plain CSS by <code class="text-ink">data-part</code>. Your classes replace the kit's where they set the same thing.
      </p>
      <div class="flex flex-wrap gap-1.5">
        <code v-for="part in api.ui.parts" :key="part" class="rounded-control bg-surface-soft px-1.5 py-0.5 font-mono text-xs text-ink">{{ part }}</code>
      </div>
      <pre class="overflow-x-auto rounded-control bg-surface-soft p-3 font-mono text-xs text-muted-strong">{{ partExample }}</pre>
      <p v-if="uiNote" class="max-w-prose text-xs text-muted">{{ uiNote }}</p>
    </section>
    </LpSwap>
  </div>
  <LpEmptyState v-else icon="lucide:file-question" title="No API data" description="Run npm run gen:meta to read it from the component's types." />
</template>
