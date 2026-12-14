<script setup lang="ts">
/*
 * An image the writer can place: its width dragged from either edge, where it
 * sits (one row of IMAGE_LAYOUTS: centred, to a side, or floated with the text
 * running around it) and a caption edited where it stands.
 *
 * With no width stored it keeps its own size, never wider than the column: an
 * icon or a small scheme is not stretched and blurred. The caption then takes
 * the picture's width (`width: 0; min-width: 100%`) rather than widening it,
 * and no less than 8rem, centred under a picture narrower than that.
 */
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/vue-3"
import { computed, nextTick, ref, watch } from "vue"
import LpEditable from "../components/LpEditable.vue"
import LpSegmented from "../components/LpSegmented.vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { isHTMLElement } from "../composables/useView"
import { startPointerDrag } from "../composables/pointerDrag"
import { useLabels } from "../composables/useLpConfig"
import { IMAGE_LAYOUTS, MIN_IMAGE_WIDTH, type ImageLabels, type ImageLayout } from "./image"

const props = defineProps<NodeViewProps>()

const text = useLabels<ImageLabels>("editorImage", {
  center: "Centre",
  left: "Left",
  right: "Right",
  wrapLeft: "Text on the right",
  wrapRight: "Text on the left",
  caption: "Add a caption",
  resize: "Drag to resize",
})

const layout = computed(() => IMAGE_LAYOUTS.find((row) => row.value === props.node.attrs.align) ?? IMAGE_LAYOUTS[0]!)
const toolbarSide = computed(() =>
  layout.value.value === "right" || layout.value.value === "wrapRight" ? "right-2" : layout.value.value === "center" ? "left-1/2 -translate-x-1/2" : "left-2",
)
const options = computed(() => IMAGE_LAYOUTS.map((row) => ({ value: row.value, icon: row.icon, ariaLabel: text.value[row.value] })))
const editable = computed(() => props.editor.isEditable)

const figure = ref<HTMLElement | null>(null)
const draft = ref<number | null>(null)
const width = computed(() => draft.value ?? (props.node.attrs.width as number | null))

const NEIGHBOURS = 12

function moved(): HTMLElement[] {
  const wrapper = figure.value?.parentElement
  if (!wrapper) return []
  const out = [wrapper]
  let next = wrapper.nextElementSibling
  while (isHTMLElement(next) && out.length <= NEIGHBOURS) {
    out.push(next)
    next = next.nextElementSibling
  }
  return out
}

watch(
  () => props.node.attrs.align,
  async () => {
    const view = figure.value?.ownerDocument.defaultView
    if (!view || prefersReducedMotion(view)) return
    const before = new Map(moved().map((el) => [el, el.getBoundingClientRect()]))
    await nextTick()
    const scope = figure.value?.ownerDocument
    const ms = durationToken("duration-medium", undefined, scope)
    const easing = easingToken("ease-emphasized", undefined, scope)
    for (const [el, from] of before) {
      if (!el.isConnected) continue
      const now = el.getBoundingClientRect()
      const dx = from.left - now.left
      const dy = from.top - now.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: ms, easing })
    }
  },
  { flush: "pre" },
)

function resize(event: PointerEvent, side: -1 | 1) {
  const wrapper = figure.value?.parentElement
  const box = wrapper?.parentElement?.getBoundingClientRect()
  const start = wrapper?.getBoundingClientRect()
  if (!box || !start) return
  const centred = layout.value.value === "center"
  startPointerDrag(event, {
    cursor: "ew-resize",
    move: (move) => {
      const delta = (move.clientX - event.clientX) * side * (centred ? 2 : 1)
      draft.value = Math.round(Math.min(100, Math.max(MIN_IMAGE_WIDTH, ((start.width + delta) / box.width) * 100)))
    },
    end: (completed) => {
      if (completed && draft.value !== null) props.updateAttributes({ width: draft.value })
      draft.value = null
    },
  })
}
</script>

<template>
  <NodeViewWrapper class="lp-image" :class="[layout.box, !width && 'w-fit max-w-full', draft === null && 'transition-[width] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none']" :style="width ? { width: `${width}%` } : undefined" data-drag-handle>
    <figure ref="figure" class="group/image relative m-0">
      <img :src="node.attrs.src" :alt="node.attrs.alt ?? ''" class="block h-auto" :class="[width ? 'w-full' : 'max-w-full', selected && editable && 'lp-image-selected']" draggable="false" />
      <template v-if="editable">
        <div
          class="absolute top-2 opacity-0 transition-opacity duration-(--duration-fast) group-hover/image:opacity-100"
          :class="[toolbarSide, selected && 'opacity-100']"
          contenteditable="false"
        >
          <LpSegmented :model-value="layout.value" :options="options" size="sm" :palette="false" @update:model-value="(value: string) => updateAttributes({ align: value as ImageLayout })" />
        </div>
        <span
          v-for="side in [-1, 1] as const"
          :key="side"
          class="absolute top-1/2 h-12 w-1.5 -translate-y-1/2 cursor-ew-resize rounded-full bg-ink/70 opacity-0 shadow transition-opacity duration-(--duration-fast) group-hover/image:opacity-100"
          :class="[side < 0 ? 'left-1.5' : 'right-1.5', selected && 'opacity-100']"
          :title="text.resize"
          contenteditable="false"
          @pointerdown.prevent.stop="resize($event, side)"
        />
      </template>
      <figcaption
        v-if="editable || node.attrs.caption"
        class="mt-1.5 text-center text-sm text-muted transition-opacity duration-(--duration-fast)"
        :style="width ? undefined : { width: 0, minWidth: '100%' }"
        :class="editable && !node.attrs.caption && !selected && 'opacity-0 group-hover/image:opacity-100 focus-within:opacity-100'"
        contenteditable="false"
      >
        <div :class="!width && 'relative left-1/2 w-full min-w-32 -translate-x-1/2'">
          <LpEditable
            v-if="editable"
            :model-value="node.attrs.caption ?? ''"
            :placeholder="text.caption"
            :label="text.caption"
            size="sm"
            trim
            :save="(value: string) => updateAttributes({ caption: value })"
          />
          <template v-else>{{ node.attrs.caption }}</template>
        </div>
      </figcaption>
    </figure>
  </NodeViewWrapper>
</template>
