import { LpChapterList } from "../../../../src"
import { EPISODE } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Chapter list",
  description:
    "The chapters of what is playing, from the track's `chapters`: a podcast, an audiobook, a long set. The one playing is marked, a press goes to its start. LpNowPlaying shows it as the `chapters` view.",
  components: { LpChapterList },
  state: () => ({ player: staged("paused", [EPISODE], 764) }),
  template: `<LpChapterList class="w-full max-w-lg" :player="player" />`,
  thumb: `<div class="h-40 w-72 overflow-hidden"><LpChapterList :player="player" /></div>`,
} satisfies EntryDef
