import { LpPlayerVolume } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player volume",
  description:
    "The volume of a music player: by default a slider over the button, so nothing beside it moves.\n\n- `variant`: `popover`, `row` (always open), `slide` (opens in the row) or `button` (mute alone).\n- A press mutes; a finger's first tap opens the slider, with mute inside. The wheel turns it 5% a notch, 1% with Shift; the arrows work on the button.\n- The `panel` slot puts your own control in the popup; `icon` your own speaker on the button.\n- `player` is a player or anything with `volume`, `muted`, `setVolume` and `setMuted`.",
  components: { LpPlayerVolume },
  state: () => ({ player: staged("paused", ALBUM, 12) }),
  template: `<div class="flex flex-wrap items-center gap-6">
  <LpPlayerVolume v-for="variant in ['popover', 'row', 'slide', 'button']" :key="variant" :variant="variant" :player="player" />
</div>`,
  thumb: `<div class="flex items-center"><LpPlayerVolume variant="row" :player="player" /></div>`,
} satisfies EntryDef
