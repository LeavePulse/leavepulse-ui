<script setup lang="ts">
/*
 * What a button that has to be held says after a short press, loaded the first
 * time one is made. LpTooltip's look, but shown by the press and not by hover:
 * a finger has no hover, and the native title never reaches it. Only for the
 * eye; the button's live region says the same words.
 */
import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom"
import { onBeforeUnmount, ref, watch } from "vue"
import { usePortalTarget } from "../composables/useView"
import { PANEL_SURFACE } from "./dropdown"

const props = defineProps<{ open: boolean; anchor: () => HTMLElement | null; text: string }>()
const emit = defineEmits<{ (e: "close"): void }>()
const portalTo = usePortalTarget()
const panel = ref<HTMLElement | null>(null)
const side = ref<"top" | "bottom">("bottom")

let stop: (() => void) | undefined
watch(panel, (element) => {
  stop?.()
  stop = undefined
  const anchor = props.anchor()
  if (!element || !anchor) return
  stop = autoUpdate(anchor, element, () => {
    void computePosition(anchor, element, {
      strategy: "fixed",
      // Under it: over the button of a dialog stands the very text being confirmed.
      placement: "bottom",
      middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
    }).then(({ x, y, placement }) => {
      side.value = placement.startsWith("bottom") ? "bottom" : "top"
      Object.assign(element.style, { left: `${x}px`, top: `${y}px` })
    })
  })
})
// A press anywhere, this button included, has moved on from the words.
const leave = () => emit("close")
watch(
  () => props.open,
  (open) => {
    const view = props.anchor()?.ownerDocument
    view?.removeEventListener("pointerdown", leave, true)
    if (open) view?.addEventListener("pointerdown", leave, true)
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  stop?.()
  props.anchor()?.ownerDocument.removeEventListener("pointerdown", leave, true)
})
</script>

<template>
  <Teleport :to="portalTo">
    <Transition
      appear
      enter-active-class="motion-safe:animate-[popover-in_var(--duration-fast)_var(--ease-emphasized)]"
      leave-active-class="motion-safe:animate-[popover-out_var(--duration-fast)_var(--ease-emphasized)]"
    >
      <div
        v-if="open"
        ref="panel"
        :class="[PANEL_SURFACE, 'pointer-events-none fixed left-0 top-0 z-(--z-tooltip) w-max max-w-[min(18rem,calc(100vw-1rem))] text-balance rounded-control px-2.5 py-1.5 text-center text-xs font-medium text-ink']"
        :data-side="side"
        aria-hidden="true"
        data-lp-hold-tip
      >{{ text }}</div>
    </Transition>
  </Teleport>
</template>
