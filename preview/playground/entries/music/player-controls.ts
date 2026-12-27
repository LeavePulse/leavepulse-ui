import { LpPlayerControls } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player controls",
  description:
    "The transport on its own: shuffle, previous, play, next, repeat, for a player of your own layout. What is on is told by the brand colour and a dot; while a track loads a ring turns round the play button.",
  components: { LpPlayerControls },
  state: () => ({ player: staged("paused", ALBUM, 12) }),
  template: `<div class="flex w-full max-w-sm flex-col items-center gap-8">
  <LpPlayerControls :player="player" />
  <LpPlayerControls :player="player" size="lg" class="w-full" />
</div>`,
  thumb: `<LpPlayerControls :player="player" />`,
} satisfies EntryDef
