import { reactive } from "vue"
import { LpReactions } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Reactions",
  description:
    "Reactions under a message or a post: a pill per emoji with its count, the viewer's own lit. Controlled: a press emits `toggle(emoji, on)` and the app updates `items`. A new pill pops in, counts roll, and a reaction the viewer adds floats a copy of its emoji up and away. Picked from the add button's picker, the emoji under the pointer pops to full size with its name in a tip; the pick lays its pill out first, then a copy arcs from the picker to it and lands with a squash, and only then does the count roll (Shift keeps the picker open, each pick flying on its own). The add button offers `choices` (a string, or `{ emoji, label }` to name it); `max` caps how many different emoji a list holds. A pill's tooltip names who reacted (`people`).",
  components: { LpReactions },
  state: () => {
    const state = reactive({
      items: [
        { emoji: "👍", count: 4, people: ["Ada", "Alan", "Grace", "Ken"] },
        { emoji: "🎉", count: 2, mine: true, people: ["You", "Linus"] },
        { emoji: "👀", count: 1, people: ["Margaret"] },
      ] as { emoji: string; count: number; mine?: boolean; people?: string[] }[],
      react(emoji: string, on: boolean) {
        const found = state.items.find((r) => r.emoji === emoji)
        if (!found) {
          state.items.push({ emoji, count: 1, mine: true, people: ["You"] })
          return
        }
        found.count += on ? 1 : -1
        found.mine = on
        state.items = state.items.filter((r) => r.count > 0)
      },
    })
    return state
  },
  template: `<div class="flex max-w-96 flex-col gap-3">
  <p class="text-sm text-muted">Shipped the new confirm buttons 🚀</p>
  <LpReactions :items="items" @toggle="react" />
  <LpReactions :items="items" size="sm" disabled />
</div>`,
  thumb: `<LpReactions :items="items" />`,
} satisfies EntryDef
