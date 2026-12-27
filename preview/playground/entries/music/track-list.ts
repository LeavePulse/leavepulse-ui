import { reactive } from "vue"
import { LpTrackList } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Track list",
  description:
    "Tracks to play: an album, a playlist, search results, or with `queue` the player's own queue. A press plays the list from that row; on the current one it pauses.\n\n- `sortable` rows move by a grip, by a held finger, and from the keyboard: Space picks up, arrows move, Escape puts back.\n- `numbered` shows the place instead of the cover.\n- Past fifty rows only those in view are drawn.\n- Right click and the \"...\" button open the same menu; `menu` changes it, `activate` changes what a press does.",
  components: { LpTrackList },
  state: () => reactive({ player: staged("paused", ALBUM, 12), tracks: [...ALBUM] }),
  template: `<LpTrackList v-model:tracks="tracks" class="w-full max-w-2xl" :player="player" sortable />`,
  thumb: `<LpTrackList class="w-72" :player="player" :tracks="tracks.slice(0, 3)" />`,
} satisfies EntryDef
