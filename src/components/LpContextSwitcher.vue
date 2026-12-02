<script lang="ts">
/** The context switcher's parts, for its `ui` prop, `lpConfig({ ui: { contextSwitcher } })` and `[data-part]` CSS. */
export type ContextSwitcherPart = "trigger" | "icon" | "label" | "chevron"
</script>

<script setup lang="ts">
/*
 * Which of an app's contexts the rail is showing — a server, a workspace, a
 * machine, a part of the product — and the menu to change it. Every app used
 * to draw this into the rail's header slot itself, each a little differently;
 * LpAppShell renders it from its `contexts` prop, and a standalone LpSidebar
 * can put it in its own header.
 *
 * The trigger shows the current context's icon and label, or whatever the
 * default slot draws (a brand mark for one context, a plain word for
 * another). Folded to icons it is the icon alone, or the label's first letter.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"
import type { AppContext } from "./sidebar"

/** Wording of the context switcher. `{label}` is the current context. */
export type ContextSwitcherLabels = {
  switch: string
  title: string
}

const props = withDefaults(
  defineProps<{
    contexts: AppContext[]
    /** The current context's id (v-model). */
    modelValue?: string
    /** The icon rail: the trigger is a square with the icon or an initial. */
    compact?: boolean
    labels?: Partial<ContextSwitcherLabels>
    /** Classes for the switcher's parts: trigger (the button it is), icon (the context's icon), label, chevron. */
    ui?: UiOverrides<ContextSwitcherPart>
    /** The app's own items, at the end of the switcher's menu. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { compact: false },
)

const emit = defineEmits<{ (e: "update:modelValue", id: string): void }>()

const text = useLabels<ContextSwitcherLabels>("contextSwitcher", { switch: "{label}, switch", title: "Switch to" }, () => props.labels)

const ui = useUi<ContextSwitcherPart>(
  "contextSwitcher",
  () => ({
    trigger: "flex min-w-0 items-center gap-2 rounded-control text-base font-semibold text-ink outline-none transition-colors hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring",
    icon: props.compact ? "" : "shrink-0 text-brand",
    label: "truncate",
    chevron: "shrink-0 text-muted",
  }),
  () => props.ui,
)

const current = computed(() => props.contexts.find((c) => c.id === props.modelValue) ?? props.contexts[0])
const initial = computed(() => [...(current.value?.label ?? "")][0] ?? "")

// The same menu opens on a click and on a right-click (Shift+F10, the menu key): the contexts, then Copy name.
const shared = useMenuItems()
const items = computed<ContextMenuItemDef[]>(() =>
  joinMenus(
    props.contexts.map((c) => ({
      label: c.label,
      icon: c.icon,
      checked: c.id === current.value?.id ? true : undefined,
      onSelect: () => {
        if (c.id !== current.value?.id) emit("update:modelValue", c.id)
      },
    })),
    current.value ? [shared.copyItem(current.value.label, shared.labels.value.copyName)] : [],
    props.menuItems,
  ),
)
</script>

<template>
  <LpDropdownMenu :items="items" :title="text.title" :palette="false" right-click-too>
    <template #trigger>
      <button
        type="button"
        :class="[ui.trigger, compact ? 'grid size-9 shrink-0 place-items-center bg-surface-soft' : 'max-w-full px-2 py-1']"
        data-lp-context-switcher
        data-part="trigger"
        :aria-label="text.switch.replace('{label}', current?.label ?? '')"
      >
        <slot :context="current" :compact="compact">
          <template v-if="compact">
            <LpIcon v-if="current?.icon" :name="current.icon" :size="17" :class="ui.icon" data-part="icon" />
            <template v-else>{{ initial }}</template>
          </template>
          <template v-else>
            <LpIcon v-if="current?.icon" :name="current.icon" :size="17" :class="ui.icon" data-part="icon" />
            <span :class="ui.label" data-part="label">{{ current?.label }}</span>
          </template>
        </slot>
        <LpIcon v-if="!compact" name="lucide:chevrons-up-down" :size="14" :class="ui.chevron" data-part="chevron" />
      </button>
    </template>
  </LpDropdownMenu>
</template>
