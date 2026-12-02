<script setup lang="ts">
/*
 * LpCodeBlock's small floating tip, loaded the first time one is wanted: the
 * hover documentation of a word, a gutter lock's reason, and the note when an
 * edit into a locked line is refused. It has LpTooltip's look (the same
 * surface and size) but is placed at a rect inside the text rather than at a
 * trigger element, which LpTooltip cannot do. The pointer can move onto it to
 * reach its link or action; the editor sends the keyboard there with Tab.
 */
import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom"
import { onBeforeUnmount, ref, watch } from "vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import { PANEL_SURFACE } from "./dropdown"
import { usePortalTarget } from "../composables/useView"

const props = defineProps<{
  open: boolean
  id: string
  rect: () => DOMRect | null
  title?: string
  body: string
  href?: string
  hrefLabel?: string
  action?: { label: string; onSelect: () => void }
  /** "status" for a refusal (read out), "tooltip" for documentation. */
  role: "status" | "tooltip"
  /** A lock icon before the title. */
  locked?: boolean
  ui: string
}>()
const emit = defineEmits<{
  (e: "pointerenter"): void
  (e: "pointerleave"): void
  /** Escape or Shift+Tab inside the tip: back to the editor. */
  (e: "back", close: boolean): void
}>()

const portalTo = usePortalTarget()
const panel = ref<HTMLElement | null>(null)
const side = ref<"top" | "bottom">("top")

const virtual = { getBoundingClientRect: () => props.rect() ?? new DOMRect() }
let stop: (() => void) | undefined
watch(panel, (element) => {
  stop?.()
  stop = undefined
  if (!element) return
  stop = autoUpdate(virtual, element, () => {
    void computePosition(virtual, element, {
      strategy: "fixed",
      placement: "top-start",
      middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    }).then(({ x, y, placement }) => {
      side.value = placement.startsWith("bottom") ? "bottom" : "top"
      Object.assign(element.style, { left: `${x}px`, top: `${y}px` })
    })
  })
})
onBeforeUnmount(() => stop?.())

/** Puts the keyboard on the tip's link or action; false when it has neither. */
function focus(): boolean {
  const target = panel.value?.querySelector<HTMLElement>("a[href], button")
  target?.focus()
  return !!target
}
defineExpose({ focus })

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault()
    event.stopPropagation()
    emit("back", true)
  } else if (event.key === "Tab") {
    const stops = [...(panel.value?.querySelectorAll<HTMLElement>("a[href], button") ?? [])]
    const at = stops.indexOf(event.target as HTMLElement)
    const next = at + (event.shiftKey ? -1 : 1)
    event.preventDefault()
    if (next < 0 || next >= stops.length) emit("back", false)
    else stops[next]!.focus()
  }
}

function run() {
  props.action?.onSelect()
  emit("back", true)
}
</script>

<template>
  <Teleport :to="portalTo">
    <Transition
      enter-active-class="motion-safe:animate-[popover-in_var(--duration-fast)_var(--ease-emphasized)]"
      leave-active-class="motion-safe:animate-[popover-out_var(--duration-fast)_var(--ease-emphasized)]"
    >
      <div
        v-if="open"
        :id="id"
        ref="panel"
        :role="role"
        :class="[PANEL_SURFACE, ui]"
        :data-side="side"
        data-part="tip"
        data-lp-code-tip
        @pointerenter="emit('pointerenter')"
        @pointerleave="emit('pointerleave')"
        @keydown="onKeydown"
      >
        <p v-if="title || locked" class="mb-0.5 flex items-center gap-1.5 font-medium text-ink">
          <LpIcon v-if="locked" name="lucide:lock" :size="11" class="shrink-0 text-muted" />
          <span v-if="title" class="font-mono">{{ title }}</span>
        </p>
        <p class="whitespace-pre-line text-muted-strong">{{ body }}</p>
        <div v-if="href || action" class="mt-1.5 flex items-center gap-2">
          <a
            v-if="href"
            :href="href"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-small text-brand underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >{{ hrefLabel }}</a>
          <LpButton v-if="action" size="xs" variant="soft" class="h-6 px-2" @click="run">{{ action.label }}</LpButton>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
