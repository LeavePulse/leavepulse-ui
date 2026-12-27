<script lang="ts">
export default { inheritAttrs: false }

/** The cover's parts, for its `ui` prop, `lpConfig({ ui: { coverArt } })` and `[data-part]` CSS. */
export type CoverArtPart = "root" | "image" | "fallback"
</script>

<script setup lang="ts">
/*
 * Artwork of a track, an album or a playlist: a square that keeps its place
 * while the picture loads, and a drawn stand-in when there is none.
 *
 *   <LpCoverArt :src="track.cover" :seed="track.album" class="size-12" />
 *
 * - It fills the width it is given; size it with a class.
 * - Without a picture (or with one that failed) it is a flat tint with a
 *   record drawn on it, the hue taken from `seed`: tracks of one album match,
 *   different albums can be told apart, and nothing pretends to be artwork.
 * - The `fallback` slot draws another stand-in, `loading` what shows while the
 *   first picture is on its way.
 * - A new picture fades in over the old one once it has loaded, so skipping
 *   through a queue never flashes an empty square.
 */
import { computed, onMounted, ref, watch } from "vue"
import { coverHue } from "./identicon"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    src?: string
    /** What the picture is of. Left out it is decorative: the title is usually beside it. */
    alt?: string
    /** What the stand-in's colour comes from: an album's name or id. */
    seed?: string
    /** Classes for the parts: root (the square), image, fallback (the drawn stand-in). */
    ui?: UiOverrides<CoverArtPart>
  }>(),
  { alt: "", seed: "" },
)

/** The picture on show; `coming` is loading over it. */
const shown = ref<string | undefined>(props.src)
const coming = ref<string>()
const loaded = ref(false)
const image = ref<HTMLImageElement | null>(null)

watch(
  () => props.src,
  (src) => {
    coming.value = undefined
    if (!src) shown.value = undefined
    else if (src !== shown.value) {
      if (shown.value) coming.value = src
      else {
        loaded.value = false
        shown.value = src
      }
    }
  },
)
// A cached picture may have loaded before the page came alive.
onMounted(() => {
  if (image.value?.complete && image.value.naturalWidth) loaded.value = true
})
function settle() {
  loaded.value = true
}
function arrive() {
  shown.value = coming.value
  coming.value = undefined
}
function fail() {
  shown.value = undefined
  coming.value = undefined
}

defineSlots<{
  /** In place of the drawn record, when there is no picture. */
  fallback?(props: { seed: string; tint: { backgroundColor: string; color: string } }): unknown
  /** In place of it while the first picture loads. */
  loading?(props: { seed: string; tint: { backgroundColor: string; color: string } }): unknown
}>()

const hue = computed(() => coverHue(props.seed))
const tint = computed(() => ({
  backgroundColor: `color-mix(in oklab, hsl(${hue.value} 45% 50%) 26%, var(--color-surface-soft))`,
  color: `color-mix(in oklab, hsl(${hue.value} 50% 50%) 55%, var(--color-ink))`,
}))

const ui = useUi<CoverArtPart>(
  "coverArt",
  () => ({
    root: "relative block aspect-square shrink-0 overflow-hidden rounded-control bg-surface-soft",
    image: "absolute inset-0 size-full object-cover transition-opacity duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    fallback: "absolute inset-0 grid place-items-center",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <span :class="rootClass" data-lp-cover-art data-part="root" :role="alt && !shown ? 'img' : undefined" :aria-label="alt && !shown ? alt : undefined" v-bind="rest">
    <span v-if="!shown || !loaded" :class="ui.fallback" :style="tint" data-part="fallback" aria-hidden="true">
      <slot :name="shown ? 'loading' : 'fallback'" :seed="seed" :tint="tint">
        <svg viewBox="0 0 48 48" class="size-full" fill="none" stroke="currentColor">
          <circle cx="24" cy="24" r="14" fill="currentColor" stroke="none" opacity="0.16" />
          <circle cx="24" cy="24" r="9.5" opacity="0.3" />
          <circle cx="24" cy="24" r="4.5" fill="currentColor" stroke="none" opacity="0.75" />
        </svg>
      </slot>
    </span>
    <img v-if="shown" ref="image" :key="shown" :src="shown" :alt="alt" draggable="false" decoding="async" :class="[ui.image, loaded ? '' : 'opacity-0']" data-part="image" @load="settle" @error="fail" />
    <Transition enter-active-class="transition-opacity duration-(--duration-medium) motion-reduce:transition-none" enter-from-class="opacity-0" @after-enter="arrive">
      <img v-if="coming" :key="coming" :src="coming" alt="" draggable="false" class="absolute inset-0 size-full object-cover" @error="fail" />
    </Transition>
  </span>
</template>
