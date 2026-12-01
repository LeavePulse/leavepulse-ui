import { reactive } from "vue"
import { LpEmojiPicker, type EmojiSet } from "../../../../src"
import type { EntryDef } from "../shared"

const STANDARD = [
  ["😀", "grinning", ["smile", "happy"]],
  ["😂", "tears of joy", ["laugh", "lol"]],
  ["😍", "heart eyes", ["love"]],
  ["🤔", "thinking", ["hmm"]],
  ["😮", "open mouth", ["wow", "surprised"]],
  ["😢", "crying", ["sad"]],
  ["😡", "angry", ["mad"]],
  ["👍", "thumbs up", ["like", "yes", "+1"]],
  ["👎", "thumbs down", ["no", "-1"]],
  ["👏", "clapping", ["applause"]],
  ["🙏", "folded hands", ["please", "thanks"]],
  ["💪", "flexed biceps", ["strong"]],
  ["🔥", "fire", ["lit", "hot"]],
  ["🎉", "party popper", ["tada", "celebrate"]],
  ["❤️", "red heart", ["love"]],
  ["✅", "check mark", ["done", "ok"]],
  ["❌", "cross mark", ["no", "wrong"]],
  ["⚠️", "warning", ["careful"]],
  ["👀", "eyes", ["look", "watching"]],
  ["🚀", "rocket", ["launch", "ship"]],
  ["⭐", "star", ["favourite"]],
  ["💡", "light bulb", ["idea"]],
  ["🐛", "bug", ["issue"]],
  ["☕", "coffee", ["break"]],
] as const

export default {
  name: "EmojiPicker",
  description:
    "Pick an emoji: the picker LpReactions opens, on its own for a composer, a status or a reaction anywhere.\n\n- `sets` are the tabs (standard, a server's own emoji as pictures, recent). A set whose `items` are unset shows as loading: load it when `v-model:set` turns to it. The search looks through every set.\n- A grid to the keyboard: from the search ↓ goes in, arrows move, ↑ on the top row goes back, Enter picks; Enter in the search picks the first result.\n- Shift with a click or Enter picks with `{ keep: true }`, to add several without closing.\n- `pressed` marks emoji already chosen; `disabled` items show dimmed (an emoji the account cannot use).",
  components: { LpEmojiPicker },
  state: () => {
    const s = reactive({
      tab: "standard",
      picked: [] as string[],
      sets: [
        { id: "standard", label: "Standard", items: STANDARD.map(([char, label, keywords]) => ({ id: char, char, label, keywords: [...keywords] })) },
        { id: "recent", label: "Recent", items: [] as { id: string; char: string; label: string }[], empty: "Nothing picked yet" },
        { id: "server", label: "This server" },
      ] as EmojiSet[],
      pick(item: { id: string; char?: string; label: string }, how: { keep: boolean }) {
        s.picked.push((item.char ?? item.id) + (how.keep ? " (kept open)" : ""))
        const recent = s.sets[1]!
        recent.items = [item, ...(recent.items ?? []).filter((i) => i.id !== item.id)].slice(0, 16)
      },
    })
    return s
  },
  template: `<div class="flex flex-col items-start gap-3">
  <LpEmojiPicker v-model:set="tab" :sets="sets" :pressed="picked.length ? [picked[picked.length - 1].split(' ')[0]] : []" @pick="pick" />
  <p class="text-xs text-muted">Picked: {{ picked.join(" ") || "—" }} · “This server” stays loading, as a set the app has not loaded yet</p>
</div>`,
  thumb: `<LpEmojiPicker :searchable="false" :columns="6" :sets="[{ id: 's', label: 'Standard', items: ['😀','😂','😍','🤔','👍','🔥','🎉','❤️','✅','👀','🚀','⭐'].map((c) => ({ id: c, char: c, label: c })) }]" />`,
} satisfies EntryDef
