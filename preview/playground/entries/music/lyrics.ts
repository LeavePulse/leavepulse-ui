import { LpLyrics } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Lyrics",
  description:
    "Lyrics that follow the song. The line being sung is bright and stands a third of the way down; pressing a line goes to it. LRC text, plain text or an array of lines.\n\n- A wheel, a finger or a key that scrolls stops the following, and a button brings it back. No timer pulls the text from under the reader.\n- `:time` and `@seek` use it without a player.",
  components: { LpLyrics },
  state: () => ({ player: staged("paused", ALBUM, 30) }),
  template: `<LpLyrics class="h-96 w-full max-w-lg" :player="player" size="lg" />`,
  thumb: `<LpLyrics class="h-32 w-64" :player="player" />`,
} satisfies EntryDef
