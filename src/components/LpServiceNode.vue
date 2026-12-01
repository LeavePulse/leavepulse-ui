<script lang="ts">
/** The service node's parts, for its `ui` prop, `lpConfig({ ui: { serviceNode } })` and `[data-part]` CSS. */
export type ServiceNodePart = "root" | "handle" | "icon" | "name" | "stack"
</script>

<script setup lang="ts">
/**
 * Custom Vue Flow node for a SERVICE inside a host frame on LpTopologyCanvas.
 * Smaller than LpInfraNode (a host). Coloured by kind (service/database/infra).
 * depends_on edges connect these across host frames. Tailwind utilities only
 * (no scoped CSS) so styles reach consumer apps via @source.
 *
 * `actions` (on the node's data, which is what the canvas forwards, or as a
 * prop) fan out of the node's top-right corner on hover or focus (LpActionFan).
 */
import { Handle, Position, type NodeProps } from "@vue-flow/core"
import { computed } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpActionFan, { type ActionFanItem } from "./LpActionFan.vue"

export interface ServiceNodeData {
  name: string
  kind?: string // service | database | infra
  stack?: string
  /** Fade the node back (search miss / not part of the focused node's graph). */
  dimmed?: boolean
  /** The node's own actions (start, stop, console), fanned out of its corner on hover or focus. */
  actions?: ActionFanItem[]
}

// Vue Flow hands a custom node all of NodeProps. Declared, they stop falling
// through onto the node's root as attributes (position="[object Object]").
const props = defineProps<
  Omit<NodeProps<ServiceNodeData>, "selected"> & {
    selected?: boolean
    /** The node's actions, when it is rendered outside a canvas; `data.actions` otherwise. */
    actions?: ActionFanItem[]
    /** Classes for the node's parts: root (the card), handle (the edge ports), icon (the kind glyph), name, stack. */
    ui?: UiOverrides<ServiceNodePart>
  }
>()
const ui = useUi<ServiceNodePart>(
  "serviceNode",
  () => ({
    root: "relative flex w-[132px] items-center gap-1.5 rounded-control border bg-surface-soft px-2 py-1.5 transition-[border-color,opacity]",
    handle: "!size-1.5 !border !border-[var(--accent)] !bg-surface",
    icon: "text-[11px] text-[var(--accent)]",
    name: "block truncate text-[11px] font-medium text-ink",
    stack: "block truncate text-[9px] text-muted",
  }),
  () => props.ui,
)
const fanActions = computed(() => props.actions ?? props.data.actions ?? [])

const kindVar: Record<string, string> = {
  service: "var(--color-brand)",
  database: "var(--color-accent)",
  infra: "var(--color-muted-strong)",
}
const accent = computed(() => kindVar[props.data.kind ?? "service"] ?? "var(--color-brand)")
const kindIcon: Record<string, string> = {
  service: "◇",
  database: "⛁",
  infra: "⬡",
}
const icon = computed(() => kindIcon[props.data.kind ?? "service"] ?? "◇")
</script>

<template>
  <div
    :class="[
      ui.root,
      selected ? 'border-[var(--accent)]' : 'border-line',
      data.dimmed ? 'opacity-30' : 'opacity-100',
    ]"
    :style="{ '--accent': accent }"
    data-lp-service-node
    data-part="root"
  >
    <Handle
      type="target"
      :position="Position.Left"
      :class="ui.handle"
      data-part="handle"
    />
    <Handle
      type="source"
      :position="Position.Right"
      :class="ui.handle"
      data-part="handle"
    />
    <span :class="ui.icon" data-part="icon">{{ icon }}</span>
    <span class="min-w-0 flex-1">
      <span :class="ui.name" data-part="name">{{ data.name }}</span>
      <!-- `stack` was accepted and then silently dropped, so anything a host
           put there vanished. It is the one line of context that fits. -->
      <span v-if="data.stack" :class="ui.stack" data-part="stack">
        {{ data.stack }}
      </span>
    </span>
    <!-- The host is the canvas's node wrapper when there is one: it is what takes focus. -->
    <LpActionFan v-if="fanActions.length" :actions="fanActions" host=".vue-flow__node" :size="30" :gap="8" :offset="30" />
  </div>
</template>
