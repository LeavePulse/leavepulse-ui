<script setup lang="ts">
/*
 * The previous and next buttons of a sideways scrolling row, a pointer's
 * shortcut to what lies past an edge: shown on whichever side still has
 * something, on hover where the pointer is fine (`auto`) or always (`true`).
 * They stay out of the tab order; the keyboard reaches the items. The parent
 * is a `group/strip`, and `relative` unless `side` draws one button in the
 * flow beside the row.
 */
import { computed } from "vue"
import { useMediaQuery } from "../composables/useMediaQuery"
import type { ScrollStrip } from "../composables/useScrollStrip"
import LpIcon from "./LpIcon.vue"

const props = defineProps<{
  strip: ScrollStrip
  buttons: boolean | "auto"
  buttonClass?: unknown
  side?: -1 | 1
}>()

const fine = useMediaQuery("(hover: hover) and (pointer: fine)")
const shown = computed(() => props.buttons === true || (props.buttons === "auto" && fine.value))
const sides = computed(() => (props.side ? [props.side] : ([-1, 1] as const)))
</script>

<template>
  <template v-if="shown">
    <button
      v-for="side in sides"
      :key="side"
      type="button"
      tabindex="-1"
      aria-hidden="true"
      :class="[
        buttonClass,
        props.side ? (side < 0 ? '-mr-7' : '-ml-7') : side < 0 ? 'left-0.5' : 'right-0.5',
        strip.overflowing.value && !(side < 0 ? strip.atStart.value : strip.atEnd.value)
          ? (buttons === true ? 'opacity-100' : 'opacity-0 group-hover/strip:opacity-100')
          : 'pointer-events-none opacity-0',
      ]"
      data-part="button"
      :data-lp-strip-button="side < 0 ? 'prev' : 'next'"
      @pointerdown.prevent
      @click="strip.page(side)"
    >
      <LpIcon :name="side < 0 ? 'lucide:chevron-left' : 'lucide:chevron-right'" :size="16" />
    </button>
  </template>
</template>
