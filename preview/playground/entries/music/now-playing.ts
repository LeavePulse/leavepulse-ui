import { LpNowPlaying } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Now playing",
  description:
    "The whole player in one view: artwork, title, seek bar, transport, and the queue or the lyrics beside them. The player bar opens it by itself; put it in a page to give it a place of its own.\n\n- It looks at its own box, not the window: the same component is a phone screen, a page and a side panel.\n- `v-model:view` is what stands beside the cover: `cover`, `queue`, `lyrics`, `chapters`, or a name of your own with the `pane` slot.\n- `backdrop` lets the cover's own colours wander behind it all; another song pours its colours in, and a pause holds them still.\n- A low box (a phone on its side, a little window) puts the cover beside the controls.",
  components: { LpNowPlaying },
  state: () => ({ player: staged("paused", ALBUM.slice(0, 3), 38) }),
  stage: "context",
  template: `<div class="h-[40rem] w-full overflow-hidden rounded-card"><LpNowPlaying :player="player" view="lyrics" backdrop playing-from="Small Hours" /></div>`,
  thumb: `<div class="h-80 w-56 [zoom:0.6]"><LpNowPlaying :player="player" /></div>`,
} satisfies EntryDef
