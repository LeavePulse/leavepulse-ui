<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A card that grows into its own dialog and shrinks back into place: a server
 * card into its details, a game tile into its page, a feature into its full
 * story. The eye follows the card, so it never loses where it was.
 *
 *   <LpMorphCard title="survival-01">
 *     <template #card>…the tile…</template>
 *     …the details…
 *   </LpMorphCard>
 *
 * - The card is a button; it opens an LpModal (focus, Escape, Back and
 *   stacking as there) whose panel flies from the card's place and size.
 *   Closing flies it back. Under reduced motion it simply opens.
 * - `v-model:open` to drive it; `size` is the modal's.
 */
import { nextTick, ref, useId, watch } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpModal from "./LpModal.vue"

const props = withDefaults(defineProps<{ title: string; description?: string; size?: InstanceType<typeof LpModal>["$props"]["size"] }>(), { size: "lg" })
const open = defineModel<boolean>("open", { default: false })
const card = ref<HTMLElement | null>(null)
const uid = useId()

function panel(): HTMLElement | null {
  const doc = card.value?.ownerDocument
  return doc?.querySelector<HTMLElement>(`[data-lp-morph-open="${uid}"]`) ?? null
}
function fly(el: HTMLElement, forward: boolean) {
  const from = card.value?.getBoundingClientRect()
  const to = el.getBoundingClientRect()
  if (!from || !to.width) return
  const dx = from.left + from.width / 2 - (to.left + to.width / 2)
  const dy = from.top + from.height / 2 - (to.top + to.height / 2)
  const sx = from.width / to.width
  const sy = from.height / to.height
  const collapsed = { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.6 }
  const expanded = { transform: "none", opacity: 1 }
  el.animate(forward ? [collapsed, expanded] : [expanded, collapsed], {
    duration: durationToken("duration-slow", 320, el) * 1.2,
    easing: easingToken("ease-emphasized", undefined, el),
  })
}
watch(open, async (now) => {
  if (!now || prefersReducedMotion()) return
  await nextTick()
  requestAnimationFrame(() => {
    const el = panel()
    if (el) fly(el, true)
  })
})
function close() {
  const el = panel()
  if (el && !prefersReducedMotion()) fly(el, false)
  open.value = false
}

const { class: rootClass, attrs: rest } = useMergedAttrs(
  () => "block w-full rounded-card border border-line bg-surface-raised text-start outline-none transition-[border-color,translate,box-shadow] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-panel focus-visible:ring-2 focus-visible:ring-ring",
)
</script>

<template>
  <button ref="card" v-bind="rest" type="button" :class="rootClass" :aria-expanded="open ? 'true' : 'false'" aria-haspopup="dialog" data-lp-morph-card :style="{ visibility: open ? 'hidden' : undefined }" @click="open = true">
    <slot name="card" />
  </button>
  <LpModal :open="open" :title="title" :description="description" :size="size" :data-lp-morph-open="uid" @update:open="(v) => (v ? (open = true) : close())">
    <slot />
  </LpModal>
</template>
