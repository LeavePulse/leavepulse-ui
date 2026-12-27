<script setup lang="ts">
/* A long pause: three dots that fill one after another until the next line (inside LpLyrics). */
import type { UseLyrics } from "../composables/useLyrics"
import LyricProgress from "./LyricProgress"

defineProps<{ start?: number; end?: number; lit: boolean; onFrame: UseLyrics["onFrame"]; calm: boolean }>()

const filled = (progress: number, dot: number) => Math.min(1, Math.max(0, progress * 3 - dot))
</script>

<template>
  <LyricProgress v-slot="{ progress }" :start="start" :end="end" :lit="lit" :on-frame="onFrame">
    <span class="flex h-[1.4em] items-center gap-[0.35em]" aria-hidden="true">
      <span
        v-for="dot in 3"
        :key="dot"
        class="size-[0.42em] rounded-full bg-current transition-[opacity,scale] duration-(--duration-slow) motion-reduce:transition-none"
        :style="{ opacity: lit ? 0.3 + 0.7 * filled(progress, dot - 1) : 0.2, scale: calm ? undefined : lit ? 1 + 0.3 * filled(progress, dot - 1) : 0.8 }"
      />
    </span>
  </LyricProgress>
</template>
