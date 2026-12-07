<script setup lang="ts">
/*
 * A notification's body, cut to a few lines, with a Show more / Show less
 * toggle that opens the rest in place. Internal: LpNotificationFeed draws one
 * per row.
 *
 * The toggle exists only when something was actually cut. Whether it was is
 * measured, not guessed from the length: a ResizeObserver re-checks when the
 * row resizes (a popover opening wider, a page column dragged), so the toggle
 * comes and goes with the layout. While open, the measurement is left alone:
 * what was cut is still what Show less goes back to.
 *
 * The height change eases through LpShift (instant under reduced motion), so
 * opening a long release note in a scrolling list does not jolt the rows
 * under it. The toggle sits above the row's stretched title link, so a press
 * on it opens the text instead of the notification.
 */
import { computed, nextTick, onMounted, ref, useId, watch } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import LpIcon from "./LpIcon.vue"
import LpShift from "./LpShift.vue"

const props = defineProps<{
  text: string
  /** Lines shown before the cut; 0 shows the whole text. */
  lines: number
  /** Offer the toggle when the text is cut. */
  expandable: boolean
  showMore: string
  showLess: string
  /** Classes for the text (the feed's `body` part) and the toggle (its `more` part). */
  bodyClass?: string
  moreClass?: string
}>()

const box = ref<HTMLElement | null>(null)
const clamped = ref(false)
const expanded = ref(false)
const id = `lp-notification-body-${useId()}`

const cut = computed(() => props.lines > 0 && !expanded.value)

function measure() {
  const el = box.value
  if (!el || expanded.value) return
  clamped.value = props.lines > 0 && el.scrollHeight > el.clientHeight + 1
}

useResizeObserver(box, () => measure())
onMounted(() => {
  measure()
  // Web fonts land after mount and change where every line breaks.
  void box.value?.ownerDocument.fonts?.ready.then(() => measure())
})
watch(
  () => [props.text, props.lines],
  async () => {
    expanded.value = false
    await nextTick()
    measure()
  },
)
watch(expanded, async (open) => {
  if (open) return
  await nextTick()
  measure()
})

const clampStyle = computed(() =>
  cut.value
    ? { display: "-webkit-box", WebkitBoxOrient: "vertical" as const, WebkitLineClamp: props.lines, overflow: "hidden" }
    : undefined,
)
</script>

<template>
  <LpShift axis="height">
    <p :id="id" ref="box" :class="bodyClass" data-part="body" :style="clampStyle">{{ text }}</p>
    <button
      v-if="expandable && clamped"
      type="button"
      :class="moreClass"
      data-part="more"
      :aria-expanded="expanded"
      :aria-controls="id"
      @click="expanded = !expanded"
    >
      {{ expanded ? showLess : showMore }}
      <LpIcon
        name="lucide:chevron-down"
        :size="12"
        class="transition-transform duration-fast motion-reduce:transition-none"
        :class="expanded ? 'rotate-180' : ''"
      />
    </button>
  </LpShift>
</template>
