import { LpPlayerBar, LpTrackList, useAudioPlayer } from "../../../../src"
import { ALBUM, soundOf } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player bar",
  description:
    "The strip at the bottom of an app that plays music. `<LpPlayerBar />` in the layout is the whole player: it rises in with the first track, holds everything in one row in a wide place and becomes a mini player in a narrow one, opening the full view.\n\n- It shows the app's one player (`useAudioPlayer()`), so nothing has to be passed to it.\n- The full view, its queue and its lyrics load when they are first opened.\n- Press a track below: the sound is synthesized in the page.",
  components: { LpPlayerBar, LpTrackList },
  state: () => ({ player: useAudioPlayer({ resolve: soundOf }), still: staged("paused", ALBUM, 41), tracks: ALBUM }),
  template: `<div class="w-full">
  <LpTrackList :tracks="tracks" />
  <LpPlayerBar :player="player" always position="static" class="mt-4" />
</div>`,
  thumb: `<div class="w-72"><LpPlayerBar :player="still" full="none" position="static" /></div>`,
} satisfies EntryDef
