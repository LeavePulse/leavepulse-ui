import { computed, reactive } from "vue"
import { LpButton, LpIcon, LpLyrics, LpSegmented } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

const song = (id: string) => ALBUM.find((track) => track.id === id)!
const lineOnly = { ...song("harbour"), id: "harbour-lines", lyrics: (song("harbour").lyrics as string).replace(/^\[bg:.*\]\n?/gm, "").replace(/<[\d:.]+>/g, "") }

export default {
  name: "Lyrics",
  description:
    "Lyrics that follow the song. The line being sung is bright and stands a third of the way down; pressing a line goes to it. LRC text, LRC with word times, plain text or an array of lines.\n\n- Words with times fill as they are sung, and the letters of a held word swell as the voice passes. A line that knows only its own time lights up whole, and `guess` fills it at a guessed pace.\n- Two voices can be lit at once, the second on the far side; a backing line stands under its line with its own times.\n- A wheel, a finger or a key that scrolls stops the following, and a button brings it back. No timer pulls the text from under the reader.\n- `:time` and `@seek` use it without a player.",
  components: { LpButton, LpIcon, LpLyrics, LpSegmented },
  state: () => {
    const players = { held: staged("paused", [song("harbour")], 5.6), duet: staged("paused", [song("kettle")], 15.9), lines: staged("paused", [lineOnly], 12) }
    const view = reactive({ shown: "held" as keyof typeof players })
    return {
      view,
      players,
      now: computed(() => players[view.shown]),
      playing: computed(() => players[view.shown].status.value === "playing"),
      songs: [
        { value: "held", label: "Held words and backing" },
        { value: "duet", label: "Two voices" },
        { value: "lines", label: "Line times only" },
      ],
    }
  },
  template: `<div class="flex w-full max-w-xl flex-col gap-4">
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="sm" @click="now.toggle()">{{ playing ? "Pause" : "Play" }}</LpButton>
    <LpSegmented v-model="view.shown" size="sm" :options="songs" />
  </div>
  <LpLyrics :key="view.shown" class="h-96" :player="now" size="lg" />
</div>`,
  thumb: `<LpLyrics class="h-32 w-64" :player="players.held" />`,
} satisfies EntryDef
