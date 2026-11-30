import { reactive } from "vue"
import { LpAvatarGroup } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import type { EntryDef } from "../shared"

export default {
  name: "Avatar group",
  description:
    "A few faces standing for a crowd: the first `max` overlap, the rest fold into \"+N\" (with one too many the last face shows instead). Each face names itself in a tooltip and the chip's tooltip lists who it hides. Hovering fans the faces apart and lifts the one under the pointer; `spread=false` keeps them stacked. `size`, `shape`; `identicon` per item for people without a picture.",
  components: { LpAvatarGroup },
  state: () =>
    reactive({
      team: [
        { name: "Sunny", src: avatarSample },
        { name: "Ada Lovelace", identicon: true },
        { name: "Alan Turing", identicon: true },
        { name: "Grace Hopper" },
        { name: "Linus Torvalds" },
        { name: "Margaret Hamilton" },
        { name: "Ken Thompson" },
        { name: "Dennis Ritchie" },
      ],
    }),
  template: `<div class="flex flex-col gap-4">
  <LpAvatarGroup :items="team" />
  <LpAvatarGroup :items="team" size="lg" :max="5" />
  <LpAvatarGroup :items="team.slice(0, 5)" size="sm" />
  <LpAvatarGroup :items="team" shape="soft" :spread="false" />
</div>`,
  thumb: `<LpAvatarGroup :items="team" size="lg" />`,
} satisfies EntryDef
