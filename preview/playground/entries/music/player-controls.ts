import { LpButton, LpIcon, LpPlayerControls } from "../../../../src"
import { ALBUM } from "../../support/music"
import { staged } from "../../support/music-stage"
import type { EntryDef } from "../shared"

export default {
  name: "Player controls",
  description:
    "A row of player buttons for a layout of your own: shuffle, previous, play, next and repeat, or any others in any order.\n\n- `items` names them: `previous back play forward next shuffle repeat rate volume lyrics queue chapters`.\n- Any other name is your own button, drawn by the slot of that name, which gets the player and the track. A slot named after a built-in one replaces it.\n- What is on is told by the brand colour and a dot; while a track loads a ring turns round the play button.",
  components: { LpButton, LpIcon, LpPlayerControls },
  state: () => ({ player: staged("paused", ALBUM, 12) }),
  template: `<div class="flex w-full max-w-sm flex-col items-center gap-8">
  <LpPlayerControls :player="player" />
  <LpPlayerControls :player="player" size="lg" class="w-full" />
  <LpPlayerControls :player="player" :items="['rate', 'back', 'play', 'forward', 'share']">
    <template #share="{ track }"><LpButton variant="ghost" square class="rounded-pill" :aria-label="'Share ' + track?.title"><LpIcon name="lucide:share-2" :size="18" /></LpButton></template>
  </LpPlayerControls>
</div>`,
  thumb: `<LpPlayerControls :player="player" />`,
} satisfies EntryDef
