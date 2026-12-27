<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpIcon, LpVideoPlayer } from "../../src"
import sample from "../../preview/assets/video-backdrop-sample.webm"

const events = ref<string[]>([])
const volume = (new URLSearchParams(location.search).get("volume") ?? undefined) as "popover" | undefined
const fitted = new URLSearchParams(location.search).has("fit")
const capped = new URLSearchParams(location.search).has("capped")
</script>

<template>
  <div class="mx-auto max-w-3xl p-4">
    <LpVideoPlayer v-if="capped" :src="sample" title="Capped clip" :remember="false" class="max-h-40" />
    <LpVideoPlayer v-else-if="!fitted" :volume-variant="volume" :src="sample" title="Sample clip" :remember="false" @play="events.push('play')" @pause="events.push('pause')" @ended="events.push('ended')">
      <template #actions="{ buttonClass }">
        <LpButton size="sm" variant="ghost" square :class="buttonClass" aria-label="Remove video" @click="events.push('removed')">
          <LpIcon name="lucide:trash-2" :size="16" />
        </LpButton>
      </template>
    </LpVideoPlayer>
    <output data-test="events">{{ events.join(",") }}</output>
    <div v-if="fitted" class="h-60 w-full">
      <LpVideoPlayer fit :src="sample" title="Fitted clip" :remember="false" />
    </div>
  </div>
</template>
