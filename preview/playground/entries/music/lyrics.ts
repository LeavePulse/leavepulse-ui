import { computed, reactive } from "vue"
import { LpButton, LpIcon, LpLyrics, LpNowPlaying, LpSegmented, LpSwitch } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

const song = (id: string) => ALBUM.find((track) => track.id === id)!
const lineOnly = { ...song("harbour"), id: "harbour-lines", lyrics: (song("harbour").lyrics as string).replace(/^\[bg:.*\]\n?/gm, "").replace(/<[\d:.]+>/g, "") }

export default {
  name: "Lyrics",
  description:
    "Lyrics that follow the song. The line being sung is bright and stands a third of the way down; pressing a line goes to it. LRC, LRC with word times, TTML, plain text or an array of lines.\n\n- Words with times fill as they are sung, and the letters of a held word swell as the voice passes. A line that knows only its own time lights up whole, and `estimateWords` fills it at an estimated pace.\n- Two voices can be lit at once, the second on the far side; a backing line stands under its line with its own times.\n- A wheel, a finger or a key that scrolls stops the following, and a button brings it back. No timer pulls the text from under the reader.\n- Translations and the sound in another alphabet stand under their line (`v-model:languages`, a button picks them), or in a second column with `columns`. A pause of four seconds is counted down by three dots.\n- `#word`, `#backing` and `#line` draw their part with its `progress`; `useLyrics` gives the same clock with no look at all.\n- `:time` and `@seek` use it without a player.",
  components: { LpButton, LpIcon, LpLyrics, LpNowPlaying, LpSegmented, LpSwitch },
  stage: "context",
  state: () => {
    const players = { held: staged("paused", [song("harbour")], 8.4), duet: staged("paused", [song("kettle")], 15.9), snow: staged("paused", [song("snow")], 2), lines: staged("paused", [lineOnly], 12) }
    const view = reactive({ shown: "held" as keyof typeof players, backdrop: true, languages: ["roman", "en"] })
    return {
      view,
      voices: { v1: { name: "Ada" }, v2: { name: "Oskar" } },
      players,
      full: staged("paused", ALBUM.slice(0, 3), 40),
      now: computed(() => players[view.shown]),
      playing: computed(() => players[view.shown].status.value === "playing"),
      songs: [
        { value: "held", label: "Held words and backing" },
        { value: "duet", label: "Two voices" },
        { value: "snow", label: "Translation" },
        { value: "lines", label: "Line times only" },
      ],
    }
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-4">
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="sm" @click="now.toggle()">{{ playing ? "Pause" : "Play" }}</LpButton>
    <LpSegmented v-model="view.shown" size="sm" :options="songs" />
  </div>
  <LpLyrics :key="view.shown" v-model:languages="view.languages" class="h-96" :player="now" :voices="voices" press="word" size="lg" />
  <div class="mt-6 flex flex-wrap items-center justify-between gap-2">
    <p class="font-medium text-ink">In the full player</p>
    <label class="flex items-center gap-2 text-sm text-muted">Colours of the cover <LpSwitch v-model="view.backdrop" /></label>
  </div>
  <div class="h-[40rem] overflow-hidden rounded-card"><LpNowPlaying :player="full" view="lyrics" :backdrop="view.backdrop" playing-from="Small Hours" /></div>
</div>`,
  thumb: `<LpLyrics class="h-32 w-64" :player="players.held" />`,
} satisfies EntryDef
