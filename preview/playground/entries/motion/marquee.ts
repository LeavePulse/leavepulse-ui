import { LpIcon, LpMarquee } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Marquee",
  description:
    "A row that scrolls on its own, round and round: partner logos, games supported, testimonials, a news ticker.\n\n- `duration` (seconds a pass), `reverse`, `vertical`, `gap`; it pauses under the pointer and with focus inside; the edges fade (`fade=false`).\n- The copy that closes the loop is hidden from screen readers and the keyboard. Under reduced motion it stands still and scrolls by hand. Pure CSS.",
  components: { LpMarquee, LpIcon },
  state: () => ({ games: ["Minecraft", "Rust", "Valheim", "Terraria", "ARK", "Palworld", "CS2", "Factorio", "7 Days to Die"] }),
  template: `<div class="flex w-[40rem] max-w-full flex-col gap-4">
  <LpMarquee :duration="25">
    <span v-for="g in games" :key="g" class="flex items-center gap-2 text-sm font-semibold text-muted"><LpIcon name="lucide:gamepad-2" :size="16" />{{ g }}</span>
  </LpMarquee>
  <LpMarquee :duration="35" reverse gap="1rem">
    <div v-for="(q, i) in ['Set up in five minutes.', 'The console is the best I have used.', 'Backups just work.', 'Finally a panel my mods understand.']" :key="i" class="w-64 rounded-card border border-line bg-surface-raised p-3 text-sm">“{{ q }}”</div>
  </LpMarquee>
</div>`,
  thumb: `<LpMarquee :duration="12" class="w-60"><span v-for="g in ['Minecraft', 'Rust', 'Valheim', 'Terraria']" :key="g" class="text-sm font-semibold text-muted">{{ g }}</span></LpMarquee>`,
} satisfies EntryDef
