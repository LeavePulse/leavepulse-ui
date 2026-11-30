import { reactive } from "vue"
import { LpButton, LpIcon, LpLiveRegion, useAnnounce } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "LiveRegion",
  description:
    "What a component says to a screen reader without showing it: a slide reached, a path copied, a row moved. Every kit component that announces uses it, so they behave alike.\n\n- `text` is read when it changes; `assertive` interrupts (the reply to a key just pressed), otherwise it waits its turn.\n- `useAnnounce()` gives `say(text)`: the same message twice in a row is read twice (a plain region reads a repeat once).\n- Always in the page, so the first message is not lost while it mounts. Nothing is drawn; the readout below only mirrors it for the preview.",
  components: { LpLiveRegion, LpButton, LpIcon },
  state: () => {
    const live = useAnnounce()
    return reactive({ live, n: 0 })
  },
  template: `<div class="flex flex-col items-start gap-3">
  <div class="flex flex-wrap gap-2">
    <LpButton variant="outline" @click="live.say('Copied server.address')">Copy (same message each time)</LpButton>
    <LpButton variant="outline" @click="live.say('Moved to position ' + (++n % 5 + 1) + ' of 5')">Move a row</LpButton>
  </div>
  <p class="text-xs text-muted">A screen reader hears: <span class="text-ink">{{ live.text || '—' }}</span></p>
  <LpLiveRegion :text="live.text" />
</div>`,
  thumb: `<div class="flex w-64 items-center gap-3 rounded-card border border-line p-3 text-sm"><LpIcon name="lucide:audio-lines" :size="18" class="text-brand" /><span class="text-muted">“Moved to position 3 of 5”</span></div>`,
  thumbState: false,
} satisfies EntryDef
