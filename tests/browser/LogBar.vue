<script setup lang="ts">
import { ref } from "vue"
import { applyTheme, dark, light, LpButton, LpLogViewer, type LogLine } from "../../src"

/* The log viewer's bar in a box of a given width, whatever the window: `w`, `own` for a button of the app's, `plain` for one level and source. */
const query = new URLSearchParams(location.search)
applyTheme(query.has("light") ? light : dark)
const width = ref(Number(query.get("w") ?? 390))
Object.assign(window, { setWidth: (next: number) => (width.value = next) })
const levels = ["info", "warn", "error"] as const
const lines: LogLine[] = Array.from({ length: 12 }, (_, i) => ({
  time: 1000 * i,
  level: query.has("plain") ? "info" : levels[i % 3]!,
  source: query.has("plain") || i % 2 ? "api" : "db",
  message: `job ${i} done`,
}))
</script>

<template>
  <div class="min-h-screen bg-surface text-ink">
    <div :style="{ width: `${width}px` }">
      <LpLogViewer :lines="lines" toolbar tools :tail="false" height="12rem">
        <template v-if="query.has('own')" #actions>
          <LpButton size="xs" variant="ghost" icon="lucide:share-2" aria-label="Share" />
        </template>
      </LpLogViewer>
    </div>
  </div>
</template>
