<script setup lang="ts">
/*
 * Props, events and slots of a component, straight from its types. The doc
 * comment on a prop is its description, so the table says what the source
 * says and nothing goes stale.
 */
import { computed } from "vue"
import { LpBadge, LpEmptyState, LpSection, LpTable } from "../../src"
import { meta } from "./meta"

const props = defineProps<{ name: string }>()

const api = computed(() => meta[props.name])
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

const EVENT_COLUMNS = [
  { key: "name", label: "Name", width: "180px" },
  { key: "type", label: "Payload" },
]
</script>

<template>
  <div v-if="api" class="flex flex-col gap-6">
    <section class="flex flex-col gap-2">
      <LpSection :title="`Props · ${api.props.length}`" level="sm" as="h3" />
      <LpTable v-if="api.props.length" :columns="PROP_COLUMNS" :rows="api.props" row-key="name" density="compact">
        <template #cell-name="{ row }">
          <span class="flex flex-col gap-1">
            <span class="flex items-center gap-1.5 font-mono text-xs text-ink">{{ row.name }}<LpBadge v-if="row.required" tone="danger" size="sm">required</LpBadge></span>
            <span v-if="row.description" class="text-xs text-muted">{{ row.description }}</span>
          </span>
        </template>
        <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ clean(String(row.type)) }}</code></template>
        <template #cell-default="{ row }"><code class="font-mono text-xs text-muted">{{ row.default ?? "—" }}</code></template>
      </LpTable>
    </section>
    <section v-if="api.ui" class="flex flex-col gap-2" data-testid="api-parts">
      <LpSection :title="`Parts · ${api.ui.parts.length}`" level="sm" as="h3" description="Restyle any of them: one instance with the ui prop, the whole app with lpConfig, or plain CSS by data-part. Your classes replace the kit's where they set the same thing." />
      <div class="flex flex-wrap gap-1.5">
        <code v-for="part in api.ui.parts" :key="part" class="rounded-control bg-surface-soft px-1.5 py-0.5 font-mono text-xs text-ink">{{ part }}</code>
      </div>
      <pre class="overflow-x-auto rounded-control bg-surface-soft p-3 font-mono text-xs text-muted-strong">{{ partExample }}</pre>
    </section>
    <section v-if="api.events.length" class="flex flex-col gap-2">
      <LpSection :title="`Events · ${api.events.length}`" level="sm" as="h3" />
      <LpTable :columns="EVENT_COLUMNS" :rows="api.events" row-key="name" density="compact">
        <template #cell-name="{ row }"><span class="font-mono text-xs text-ink">{{ row.name }}</span></template>
        <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ row.type }}</code></template>
      </LpTable>
    </section>
    <section v-if="api.slots.length" class="flex flex-col gap-2">
      <LpSection :title="`Slots · ${api.slots.length}`" level="sm" as="h3" />
      <LpTable :columns="EVENT_COLUMNS" :rows="api.slots" row-key="name" density="compact">
        <template #cell-name="{ row }"><span class="font-mono text-xs text-ink">{{ row.name }}</span></template>
        <template #cell-type="{ row }"><code class="font-mono text-xs break-words text-brand">{{ row.type }}</code></template>
      </LpTable>
    </section>
  </div>
  <LpEmptyState v-else icon="lucide:file-question" title="No API data" description="Run npm run gen:meta to read it from the component's types." />
</template>
