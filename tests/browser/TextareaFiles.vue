<script setup lang="ts">
import { ref } from "vue"
import { LpTextarea } from "../../src"

const text = ref("")
const files = ref<File[]>([])
const rejected = ref<string[]>([])
const insideFiles = ref<File[]>([])
const movingFiles = ref<File[]>([new File(["x"], "moving.txt", { type: "text/plain", lastModified: 1 })])
// The moving field only where its tests ask for it, so the others count their own chips.
const moving = new URLSearchParams(location.search).has("moving")
const place = ref<"below" | "inside">("below")
// A field with a live maxFiles and a counter, where its tests ask for it.
const limited = new URLSearchParams(location.search).has("limited")
const limit = ref(2)
const limitedText = ref("hello")
const limitedFiles = ref<File[]>([])
const limitedRejected = ref<string[]>([])
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <button type="button" data-testid="before">Before</button>
    <LpTextarea
      v-model="text"
      v-model:files="files"
      attachments
      accept="image/*,.txt"
      aria-label="Note"
      @rejected="(r) => rejected.push(...r.map((x) => `${x.file.name}:${x.cause}`))"
    />
    <LpTextarea v-model:files="insideFiles" attachments attachments-place="inside" aria-label="Inside" data-testid="inside" />
    <template v-if="moving">
    <button type="button" data-testid="flip" @click="place = place === 'below' ? 'inside' : 'below'">Flip</button>
    <div data-testid="moving"><LpTextarea v-model:files="movingFiles" attachments :attachments-place="place" aria-label="Moving" /></div>
    <p data-testid="after-moving">After</p>
    </template>
    <template v-if="limited">
    <button type="button" data-testid="limit-up" @click="limit++">More</button>
    <button type="button" data-testid="limit-down" @click="limit--">Fewer</button>
    <div data-testid="limited">
      <LpTextarea
        v-model="limitedText"
        v-model:files="limitedFiles"
        attachments
        counter
        maxlength="100"
        :max-files="limit"
        aria-label="Limited"
        @rejected="(r) => limitedRejected.push(...r.map((x) => `${x.file.name}:${x.cause}`))"
      />
    </div>
    <p data-testid="limited-rejected">{{ limitedRejected.join(",") }}</p>
    </template>
    <p data-testid="files">{{ files.map((f) => f.name).join(",") }}</p>
    <p data-testid="rejected">{{ rejected.join(",") }}</p>
  </div>
</template>
