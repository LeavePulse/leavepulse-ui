import { reactive } from "vue"
import { LpLikeButton } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Like button",
  description:
    "A heart with its count. Liking it: the heart vanishes, a disc blooms and hollows into a ring, seven pairs of dots burst out in the `burst` tones, and the heart springs back filled, past its size. Only the digits that changed roll, each a beat after the one to its right: up when liking, down when taking it back (19 → 20 rolls the 9, then the 1). `v-model:liked` and `v-model:count` (or a plain `:count` the app keeps). A toggle button (`aria-pressed`); right-click or Shift+F10 for like/unlike and copy the count. A like is heard; reduced motion just fills the heart.",
  related: [
    { id: "reactions", description: "Several emoji with counts under a message, picked from a palette." },
    { id: "rating", description: "A score out of five; `icon` can be a heart." },
  ],
  components: { LpLikeButton },
  state: () =>
    reactive({
      liked: false,
      count: 19,
      starred: true,
      stars: 1204,
      tone: "danger",
      size: "md" as "sm" | "md" | "lg",
    }),
  template: `<div class="flex flex-wrap items-center gap-4">
  <LpLikeButton v-model:liked="liked" v-model:count="count" :tone="tone" :size="size" />
  <LpLikeButton v-model:liked="starred" v-model:count="stars" icon="lucide:star" tone="warning" :burst="['warning', 'brand', 'success']" :size="size" />
  <LpLikeButton :liked="false" :size="size" />
  <LpLikeButton :liked="true" :count="7" disabled :size="size" />
</div>`,
  thumb: `<div class="flex items-center gap-3">
  <LpLikeButton v-model:liked="liked" v-model:count="count" />
  <LpLikeButton :liked="true" :count="1204" />
</div>`,
  thumbLoop: { every: 1600, frames: [{ liked: false, count: 19 }, { liked: true, count: 20 }] },
} satisfies EntryDef
