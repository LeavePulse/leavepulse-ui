import { LpPlayerSeek } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player seek",
  description:
    "Where the music is, and the way to go elsewhere in it. A drag moves the thumb and the sound jumps once, on release.\n\n- Arrows step 5 seconds, Page Up and Page Down 30, Home and End go to the ends; the wheel steps too.\n- `times` puts the clocks beside the bar, under it, or nowhere; `remaining` counts down.\n- A stream shows a \"Live\" mark instead.",
  components: { LpPlayerSeek },
  state: () => ({ player: staged("paused", ALBUM, 41) }),
  template: `<div class="flex w-full max-w-lg flex-col gap-8">
  <LpPlayerSeek :player="player" />
  <LpPlayerSeek :player="player" times="below" remaining />
</div>`,
  thumb: `<LpPlayerSeek class="w-64" :player="player" />`,
} satisfies EntryDef
