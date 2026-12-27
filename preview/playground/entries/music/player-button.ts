import { LpPlayerButton } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player button",
  description:
    "One button of a music player, by what it does. Its name, its state and its key in the tip come with it; the slot swaps the icon alone.\n\n- `variant` is how it gives what it has: the volume over the button, in the row or mute alone, the speed as a menu, a row or a press at a time, the queue in a popup, a drawer or the full view.\n- The `panel` slot is what a popup or a drawer holds, with its opening, focus and closing kept.",
  components: { LpPlayerButton },
  state: () => ({ player: staged("paused", ALBUM, 12) }),
  template: `<div class="flex flex-wrap items-center gap-3">
  <LpPlayerButton v-for="action in ['shuffle', 'previous', 'back', 'play', 'forward', 'next', 'repeat', 'rate', 'volume', 'lyrics', 'queue']" :key="action" :action="action" :player="player" />
  <LpPlayerButton action="play" size="lg" :player="player" />
</div>`,
  thumb: `<div class="flex items-center gap-2"><LpPlayerButton action="back" :player="player" /><LpPlayerButton action="play" size="lg" :player="player" /><LpPlayerButton action="forward" :player="player" /></div>`,
} satisfies EntryDef
