<script lang="ts">
/** The morph card's parts, for its `ui` prop, `lpConfig({ ui: { morphCard } })` and `[data-part]` CSS. The dialog is an LpModal, styled through `ui.modal`. */
export type MorphCardPart = "root"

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
import { useUi, type UiOverrides } from "../composables/useUi"
import LpModal from "./LpModal.vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { afterMenuCloses } from "../composables/menuRoot"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    size?: InstanceType<typeof LpModal>["$props"]["size"]
    /** Class overrides per part: root (the card button). */
    ui?: UiOverrides<MorphCardPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key), headed by the
     * title: Open and Copy name. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the card's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { size: "lg", menu: true },
)
const open = defineModel<boolean>("open", { default: false })

/* Loaded on the first right-click. The card opens a dialog rather than a page, so there is no link to copy. */
const cardMenu = useMenuHost(
  () => true,
  (items) => ({
    title: props.title,
    items: joinMenus(
      [
        { label: items.labels.value.open, icon: "lucide:maximize-2", onSelect: () => afterMenuCloses(() => (open.value = true), card.value) },
        items.copyItem(props.title, items.labels.value.copyName),
      ],
      props.menuItems,
    ),
  }),
  { enabled: () => props.menu },
)
const card = ref<HTMLElement | null>(null)
const uid = useId()

function panel(): HTMLElement | null {
  const doc = card.value?.ownerDocument
  return doc?.querySelector<HTMLElement>(`[data-lp-morph-open="${uid}"]`) ?? null
}
function fly(el: HTMLElement, forward: boolean): Promise<unknown> {
  const from = card.value?.getBoundingClientRect()
  const to = el.getBoundingClientRect()
  if (!from || !to.width) return Promise.resolve()
  const dx = from.left + from.width / 2 - (to.left + to.width / 2)
  const dy = from.top + from.height / 2 - (to.top + to.height / 2)
  const sx = from.width / to.width
  const sy = from.height / to.height
  const collapsed = { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: forward ? 0.6 : 0 }
  const expanded = { transform: "none", opacity: 1 }
  return el
    .animate(forward ? [collapsed, expanded] : [expanded, collapsed], {
      duration: durationToken("duration-slow", 320, el) * 1.2,
      easing: easingToken("ease-emphasized", undefined, el),
      fill: forward ? "none" : "forwards",
    })
    .finished.catch(() => {})
}

/*
 * What is on screen, apart from `open`: closing flies the panel home first and
 * only then shuts the modal (whose own exit would otherwise cut the flight a
 * third of the way), and the card stays hidden until the panel has landed on it.
 * The same whether the close came from inside or through v-model.
 */
const shown = ref(open.value)
const cardHidden = ref(open.value)
watch(open, async (now) => {
  if (now) {
    shown.value = true
    cardHidden.value = true
    if (prefersReducedMotion()) return
    await nextTick()
    requestAnimationFrame(() => {
      const el = panel()
      if (el) void fly(el, true)
    })
    return
  }
  const el = panel()
  if (el && shown.value && !prefersReducedMotion()) await fly(el, false)
  if (open.value) return
  shown.value = false
  cardHidden.value = false
})
function close() {
  open.value = false
}

const ui = useUi<MorphCardPart>(
  "morphCard",
  () => ({
    root: "block w-full rounded-card border border-line bg-surface-raised text-start outline-none transition-[border-color,translate,box-shadow] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-panel focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <button ref="card" v-bind="rest" type="button" :class="rootClass" :aria-expanded="open ? 'true' : 'false'" aria-haspopup="dialog" data-lp-morph-card data-part="root" :style="{ visibility: cardHidden ? 'hidden' : undefined }" @click="open = true" @contextmenu="cardMenu.onContextMenu">
    <slot name="card" />
    <LazyMenu v-if="cardMenu.wanted.value" v-bind="cardMenu.props" />
  </button>
  <LpModal :open="shown" :title="title" :description="description" :size="size" :data-lp-morph-open="uid" @update:open="(v) => (v ? (open = true) : close())">
    <slot />
  </LpModal>
</template>
