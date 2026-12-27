<script lang="ts">
export type PlayerGlyphName = "previous" | "next" | "shuffle" | "repeat" | "repeatOne" | "queue" | "lyrics" | "chapters" | "back" | "forward" | "note" | "expand" | "offline"
</script>

<script setup lang="ts">
import { computed } from "vue"
import { useLook } from "../looks/look"

/*
 * The music player's own icons. They are drawn here rather than named from
 * the kit's icon set because that set travels with every component: eight
 * more names there would make a page with one button carry a music player's
 * icons. Previous and next are solid, as the play glyph between them is; the
 * rest are lines of the set's weight.
 */
withDefaults(defineProps<{ name: PlayerGlyphName; size?: number; /** The number inside back and forward. */ seconds?: number }>(), { size: 18, seconds: 15 })

/** The pixel look draws with whole pixels and square ends. */
const look = useLook()
const square = computed(() => look.value?.motion === "stepped")

const LINES: Partial<Record<PlayerGlyphName, string>> = {
  shuffle: "M3 7h3.2c1.5 0 2.8.7 3.6 1.9l4.4 6.2c.8 1.2 2.1 1.9 3.6 1.9H21M18 14l3 3-3 3M3 17h3.2c1.4 0 2.6-.6 3.4-1.6M14.4 8.6C15.2 7.6 16.4 7 17.8 7H21M18 4l3 3-3 3",
  repeat: "M17 2.5l3.5 3.5L17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5L3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13",
  repeatOne: "M17 2.5l3.5 3.5L17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5L3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13M11 10.7l1.3-.9v4.7",
  queue: "M4 6h16M4 11h10M4 16h7M16 13.2v6.6l5-3.3z",
  lyrics: "M20.8 8.2a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM11 9.6l-7 8.2a1.3 1.3 0 0 0 .07 1.77l.36.36a1.3 1.3 0 0 0 1.77.07l8.2-7M12.3 4.7l7 7",
  chapters: "M10 6h11M10 12h11M10 18h11M3.5 4.5L5.5 6l-2 1.5zM3.5 12h2M3.5 18h2",
  back: "M7.2 5.2A8.5 8.5 0 1 1 3.6 13M7.6 1.8L7 5.4l3.6.8",
  forward: "M16.8 5.2A8.5 8.5 0 1 0 20.4 13M16.4 1.8l.6 3.6-3.6.8",
  note: "M9 18V5.5l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  expand: "M6 15l6-6 6 6",
  offline: "M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 4.7-2.6M19 12.9a10 10 0 0 0-2-1.5M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.3-3.8M12 20h.01",
}
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" class="shrink-0" :shape-rendering="square ? 'crispEdges' : undefined" fill="none" aria-hidden="true">
    <!-- A little room of the same colour round the shapes rounds their corners. -->
    <g v-if="name === 'previous' || name === 'next'" fill="currentColor" stroke="currentColor" stroke-width="1.8" :stroke-linejoin="square ? 'miter' : 'round'" class="rtl:origin-center rtl:-scale-x-100">
      <path v-if="name === 'next'" d="M5.5 5.5v13L15 12zM18.5 5.5v13" />
      <path v-else d="M18.5 5.5v13L9 12zM5.5 5.5v13" />
    </g>
    <path v-else :d="LINES[name]" stroke="currentColor" :stroke-width="square ? 2 : 1.9" :stroke-linecap="square ? 'square' : 'round'" :stroke-linejoin="square ? 'miter' : 'round'" />
    <text v-if="name === 'back' || name === 'forward'" x="12" y="15.6" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor">{{ seconds }}</text>
  </svg>
</template>
