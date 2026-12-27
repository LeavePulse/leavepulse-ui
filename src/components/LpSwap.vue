<script lang="ts">
/** The swap's parts, for its `ui` prop, `lpConfig({ ui: { swap } })` and `[data-part]` CSS. */
export type SwapPart = "root" | "content"
</script>

<script setup lang="ts">
/*
 * One piece of content standing in for another: the section picked in a side
 * nav, the step of a wizard, the view chosen in a segmented control. Without
 * it the old content vanishes and the new one appears in the same frame, and
 * everything below jumps to the new height.
 *
 *   <LpSidebar v-model="section" :items="items" />
 *   <LpSwap :swap-key="section">
 *     <SectionBody :name="section" />
 *   </LpSwap>
 *
 * The outgoing content fades out quickly, the incoming one rises in the way
 * LpTabs panels do (`rise-in`), and the box eases between the two heights
 * through LpShift, so what sits under it glides instead of jolting.
 *
 * `direction` makes it a step: `forward` slides the new content in from the
 * end (the next step of a wizard, a later month), `back` from the start; RTL
 * flips both. `axis` is which size eases (LpShift's: height, width, both).
 *
 * `swapKey` is what decides that the content is "another one". Change it per
 * section, not per record: a key that changes on every reload replays the
 * entrance for data that merely refreshed.
 */
import { computed } from "vue"
import type { ShiftAxis } from "../composables/useShift"
import LpShift from "./LpShift.vue"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    /** Identity of the current content; a new value plays the swap. */
    swapKey: string | number
    /** Turn the motion off (the content still swaps). */
    disabled?: boolean
    /** A step: `forward` comes in from the end, `back` from the start; `none` rises in place. */
    direction?: "none" | "forward" | "back"
    /** Which size eases between the two: height (default), width or both. */
    axis?: ShiftAxis
    /** Classes for the parts: root (the easing box), content (the wrapper of the current content, the one that swaps). */
    ui?: UiOverrides<SwapPart>
  }>(),
  { direction: "none", axis: "height" },
)

const ui = useUi<SwapPart>("swap", () => ({ root: "", content: "" }), () => props.ui)

const SLIDE = "transition-[opacity,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
const motion = computed(() => {
  if (props.direction === "forward")
    return { enterActive: SLIDE, enterFrom: "opacity-0 translate-x-3 rtl:-translate-x-3", leaveActive: SLIDE.replace("--duration-medium", "--duration-fast"), leaveTo: "opacity-0 -translate-x-3 rtl:translate-x-3" }
  if (props.direction === "back")
    return { enterActive: SLIDE, enterFrom: "opacity-0 -translate-x-3 rtl:translate-x-3", leaveActive: SLIDE.replace("--duration-medium", "--duration-fast"), leaveTo: "opacity-0 translate-x-3 rtl:-translate-x-3" }
  return {
    enterActive: "animate-[rise-in_var(--duration-medium)_var(--ease-emphasized)] [--rise:6px] motion-reduce:animate-none",
    enterFrom: "",
    leaveActive: "transition-opacity duration-[var(--duration-fast)] ease-out motion-reduce:transition-none",
    leaveTo: "opacity-0",
  }
})
</script>

<template>
  <LpShift :axis="axis" :disabled="disabled" :class="ui.root" data-lp-swap data-part="root">
    <Transition
      :mode="disabled ? undefined : 'out-in'"
      :css="!disabled"
      :enter-active-class="motion.enterActive"
      :enter-from-class="motion.enterFrom"
      :leave-active-class="motion.leaveActive"
      :leave-to-class="motion.leaveTo"
    >
      <div :key="swapKey" :class="ui.content" data-part="content">
        <slot />
      </div>
    </Transition>
  </LpShift>
</template>
