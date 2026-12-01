<script setup lang="ts">
/* lp-ui: none — a visually hidden status region; nothing on screen to restyle */
/*
 * The kit's one way to speak to a screen reader without showing anything: a
 * hidden status region that reads `text` when it changes. Every component that
 * announces (a slide reached, a copy, a move, an upload done) uses it, so they
 * all behave alike: polite by default, read whole (aria-atomic), always in the
 * page so the first message is not lost while the region mounts.
 *
 *   <LpLiveRegion :text="status" />
 *   <LpLiveRegion :text="live.text" assertive />   // live = useAnnounce()
 *
 * `assertive` interrupts, for the reply to a key just pressed (a sortable
 * list's "moved to 3 of 5"); anything else waits its turn.
 */
withDefaults(defineProps<{ text?: string; assertive?: boolean }>(), { text: "", assertive: false })
</script>

<template>
  <span
    class="sr-only"
    :role="assertive ? 'alert' : 'status'"
    :aria-live="assertive ? 'assertive' : 'polite'"
    aria-atomic="true"
    data-lp-live-region
  >{{ text }}</span>
</template>
