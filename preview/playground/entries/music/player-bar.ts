import { LpPlayerBar, LpTrackList, useAudioPlayer } from "../../../../src"
import { ALBUM, soundOf } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player bar",
  description:
    "The strip at the bottom of an app that plays music. `<LpPlayerBar />` in the layout is the whole player: it rises in with the first track, holds everything in one row in a wide place and becomes a mini player in a narrow one, opening the full view.\n\n- It shows the app's one player (`useAudioPlayer()`), so nothing has to be passed to it.\n- The full view, its queue and its lyrics load when they are first opened.\n- `controls`, `tools` and `mini` name the buttons, your own among them, each with a `variant` (the volume over its button or in the row, the queue in a popup, a drawer or the full view).\n- Every part has a slot for its inside (`volume-panel`, `seek-rail`, `cover-art`) and one for the whole of it (`volume`, `seek`, `cover`), all given the same data and actions.\n- Keys, right clicks and the wheel work by themselves: press `?` with the focus in the player for the list. `keys`, `menus` and `wheel` change them, `hotkeys` lets the keys work from anywhere.\n- Press a track below: the sound is synthesized in the page.",
  components: { LpPlayerBar, LpTrackList },
  state: () => ({ player: useAudioPlayer({ resolve: soundOf }), still: staged("paused", ALBUM, 41), tracks: ALBUM }),
  template: `<div class="w-full">
  <LpTrackList :tracks="tracks" />
  <LpPlayerBar :player="player" show-empty position="static" class="mt-4" />
</div>`,
  thumb: `<div class="w-72"><LpPlayerBar :player="still" full="none" position="static" /></div>`,
} satisfies EntryDef
