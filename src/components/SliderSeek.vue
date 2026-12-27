<script lang="ts">
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/* LpSlider's `seek`, loaded with the first one: the strip in the kit's own classes, over which go the slider's. */
import { computed, useAttrs } from "vue"
import { mergeClass } from "../composables/useMergedClass"
import SliderStrip, { STRIP, type StripPart } from "./SliderStrip.vue"

const props = defineProps<{ ui: Record<StripPart, string> }>()
const attrs = useAttrs()
const look = computed(() => Object.fromEntries((Object.keys(props.ui) as StripPart[]).map((part) => [part, mergeClass(STRIP[part], props.ui[part])])) as Record<StripPart, string>)
/** Whatever else LpSlider says goes to the strip as it is. */
const given = computed(() => ({ ...attrs, class: undefined }) as unknown as Omit<InstanceType<typeof SliderStrip>["$props"], "ui">)
const root = computed(() => mergeClass(STRIP.root, attrs.class as string))
</script>

<template>
  <SliderStrip v-bind="given" :class="root" :ui="look">
    <template v-if="$slots.track" #track="given"><slot name="track" v-bind="given" /></template>
    <template v-if="$slots.hint" #hint="given"><slot name="hint" v-bind="given" /></template>
    <slot />
  </SliderStrip>
</template>
