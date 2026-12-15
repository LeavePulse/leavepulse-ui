<script setup lang="ts">
/*
 * LpCodeBlock's completion list, loaded the first time it is wanted. A
 * listbox floating at the caret (the editor hands over the caret's rect) with
 * the active item's documentation beside it, or under it when the window has
 * no room beside. Focus stays in the editor: it moves the active row and
 * points aria-activedescendant at it; the rows only take the mouse.
 */
import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom"
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import type { CodeCompletion } from "./codeEditing"
import { OPTION_ITEM, PANEL_SURFACE } from "./dropdown"
import { scrollToElement } from "../composables/scroll"
import { usePortalTarget } from "../composables/useView"
import PanelScrollbar from "./PanelScrollbar.vue"

const props = defineProps<{
  open: boolean
  items: CodeCompletion[]
  active: number
  /** The listbox's id; option i is `${id}-${i}`, the docs pane `${id}-docs`. */
  id: string
  rect: () => DOMRect | null
  label: string
  deprecated: string
  ui: { completions: string; completion: string; docs: string }
}>()
const emit = defineEmits<{ (e: "pick", index: number): void; (e: "activate", index: number): void }>()

const portalTo = usePortalTarget()
const panel = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
const side = ref<"top" | "bottom">("bottom")
/* The documentation goes under the list when there is no room beside it. */
const stacked = ref(false)

const docs = computed(() => props.items[props.active]?.documentation)

watch(
  () => [props.active, props.items] as const,
  () =>
    void nextTick(() =>
      scrollToElement(list.value?.querySelector(`[data-index="${props.active}"]`), { container: list.value ?? undefined }),
    ),
)

const virtual = { getBoundingClientRect: () => props.rect() ?? new DOMRect() }
let stop: (() => void) | undefined
watch(panel, (element) => {
  stop?.()
  stop = undefined
  if (!element) return
  stop = autoUpdate(virtual, element, () => {
    void computePosition(virtual, element, {
      strategy: "fixed",
      placement: "bottom-start",
      middleware: [
        offset(4),
        flip({ padding: 8 }),
        shift({ padding: 8 }),
        size({
          padding: 8,
          apply: ({ availableWidth }) => {
            // List (16rem) and documentation (18rem) side by side need about 34rem.
            stacked.value = availableWidth < 34 * 16
          },
        }),
      ],
    }).then(({ x, y, placement }) => {
      side.value = placement.startsWith("top") ? "top" : "bottom"
      Object.assign(element.style, { left: `${x}px`, top: `${y}px` })
    })
  })
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <Teleport :to="portalTo">
    <Transition
      enter-active-class="motion-safe:animate-[popover-in_var(--duration-fast)_var(--ease-emphasized)]"
      leave-active-class="motion-safe:animate-[popover-out_var(--duration-fast)_var(--ease-emphasized)]"
    >
      <div
        v-if="open && items.length"
        ref="panel"
        :class="[PANEL_SURFACE, ui.completions, stacked ? 'flex-col' : 'flex-row items-start']"
        :data-side="side"
        data-part="completions"
        data-lp-code-completions
        @mousedown.prevent
      >
        <div
          :id="id"
          ref="list"
          role="listbox"
          :aria-label="label"
          class="max-h-[calc(8*1.75rem+0.5rem)] w-64 max-w-full shrink-0 overflow-y-auto p-1"
        >
          <PanelScrollbar />
          <div
            v-for="(item, i) in items"
            :id="`${id}-${i}`"
            :key="`${item.kind ?? ''}:${item.label}`"
            role="option"
            :aria-selected="i === active"
            :aria-describedby="i === active && item.documentation ? `${id}-docs` : undefined"
            :data-index="i"
            :data-highlighted="i === active ? '' : undefined"
            :class="[OPTION_ITEM, ui.completion, 'motion-reduce:animate-none']"
            data-part="completion"
            @mouseenter="emit('activate', i)"
            @click="emit('pick', i)"
          >
            <span
              v-if="item.kind"
              class="shrink-0 rounded-small bg-ink/[0.06] px-1 py-px text-[10px] uppercase leading-none tracking-wide text-muted"
              data-kind
            >{{ item.kind }}</span>
            <span class="min-w-0 truncate font-mono text-xs" :class="item.deprecated ? 'text-muted line-through' : ''">{{ item.label }}</span>
            <span v-if="item.deprecated" class="sr-only">({{ deprecated }})</span>
            <span v-if="item.detail" class="ml-auto min-w-0 shrink truncate pl-2 text-[11px] text-muted">{{ item.detail }}</span>
          </div>
        </div>
        <!-- One pane with a stable id (the active option points at it); only its text fades as the active item changes. -->
        <div
          v-if="docs"
          :id="`${id}-docs`"
          :class="[ui.docs, stacked ? 'w-full border-t' : 'w-72 self-stretch border-l']"
          data-part="docs"
        >
          <Transition
            enter-active-class="motion-safe:transition-opacity motion-safe:duration-(--duration-fast) motion-safe:ease-(--ease-emphasized)"
            enter-from-class="opacity-0"
            leave-active-class="hidden"
          >
            <span :key="active">{{ docs }}</span>
          </Transition>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
