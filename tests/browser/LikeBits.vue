<script setup lang="ts">
import { ref } from "vue"
import { LpLikeButton, LpReactions, type Reaction } from "../../src"

const liked = ref(false)
const count = ref(19)
const tenLiked = ref(false)
const ten = ref(10)
const reactions = ref<Reaction[]>([{ emoji: "👍", count: 2 }])
function react(emoji: string, on: boolean) {
  const found = reactions.value.find((r) => r.emoji === emoji)
  if (found) {
    found.count += on ? 1 : -1
    found.mine = on
    reactions.value = reactions.value.filter((r) => r.count > 0)
  } else reactions.value = [...reactions.value, { emoji, count: 1, mine: true }]
}
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-10">
    <button type="button" data-testid="pre-like">before</button>
    <LpLikeButton v-model:liked="liked" v-model:count="count" data-testid="like" />
    <p data-testid="like-state">{{ liked }} {{ count }}</p>
    <LpLikeButton v-model:liked="tenLiked" v-model:count="ten" data-testid="ten" />
    <LpLikeButton :liked="false" data-testid="bare" />
    <div class="h-40" />
    <LpReactions :items="reactions" @toggle="react" />
    <p data-testid="reactions">{{ reactions.map((r) => `${r.emoji}${r.count}${r.mine ? '*' : ''}`).join(" ") }}</p>
  </div>
</template>
