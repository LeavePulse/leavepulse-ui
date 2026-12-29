<script setup lang="ts">
/*
 * A video's face in a grid or a strip (LpMediaGallery's tile, LpLightbox's
 * filmstrip): its poster, or without one its first frame, under a round play
 * badge and, when there is room and it is known, its length.
 *
 * Without a poster the frame comes from the video itself: metadata and the
 * one frame at a tenth of a second (a media fragment), never the whole file.
 * Its length comes along with the metadata when the item did not say it.
 */
import { computed, ref } from "vue"
import { useMediaInput } from "../composables/mediaInput"
import PlayGlyph from "./PlayGlyph.vue"
import type { LightboxItem } from "./lightbox"
import { formatClipTime } from "./videoBackdrop"

const props = defineProps<{
  item: LightboxItem
  /** Classes for the picture itself (the gallery's blur and dimming ride on it). */
  mediaClass?: string | (string | false | undefined)[]
  /** A small thumbnail: the badge shrinks and the length is left out. */
  compact?: boolean
  alt?: string
}>()

const measured = ref<number | null>(null)
const length = computed(() => props.item.duration ?? measured.value)
const still = computed(() => props.item.poster ?? props.item.thumb)
const el = ref<HTMLVideoElement | null>(null)
const { address } = useMediaInput(el, () => (still.value ? undefined : (props.item.media ?? props.item.src)))
</script>

<template>
  <img
    v-if="still"
    :src="still"
    :alt="alt ?? ''"
    loading="lazy"
    decoding="async"
    class="size-full object-cover"
    :class="mediaClass"
    draggable="false"
  />
  <video
    v-else
    ref="el"
    :src="address === undefined ? undefined : `${address}#t=0.1`"
    preload="metadata"
    muted
    playsinline
    tabindex="-1"
    aria-hidden="true"
    class="pointer-events-none size-full object-cover"
    :class="mediaClass"
    @loadedmetadata="(e) => Number.isFinite((e.target as HTMLVideoElement).duration) && (measured = (e.target as HTMLVideoElement).duration)"
  />
  <span class="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
    <span
      class="flex items-center justify-center rounded-full bg-white/90 text-neutral-950 shadow-[0_4px_16px_rgb(0_0_0/0.3)] backdrop-blur-sm transition-transform duration-(--duration-fast) ease-(--ease-emphasized) group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      :class="compact ? 'size-6' : 'size-10'"
    >
      <PlayGlyph :size="compact ? 12 : 18" />
    </span>
  </span>
  <span
    v-if="!compact && length"
    class="pointer-events-none absolute right-1.5 bottom-1.5 rounded-pill bg-black/60 px-1.5 py-0.5 text-[10px] text-white tabular-nums"
    aria-hidden="true"
  >{{ formatClipTime(length) }}</span>
</template>
