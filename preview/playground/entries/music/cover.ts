import { LpCover } from "../../../../src"
import { ALBUM } from "../../support/music"
import type { EntryDef } from "../shared"

export default {
  name: "Cover",
  description:
    "Artwork of a track, an album or a playlist: a square that keeps its place while the picture loads, and a drawn stand-in when there is none. The stand-in's hue comes from `seed`, so tracks of one album match.\n\n- Size and shape are classes: `size-24`, `rounded-full`, `aspect-video`.\n- A new picture fades in over the old one once it has loaded.",
  components: { LpCover },
  state: () => ({ cover: ALBUM[0]!.cover, second: ALBUM[1]!.cover }),
  template: `<div class="flex flex-wrap items-end gap-4">
  <LpCover :src="cover" class="size-32" />
  <LpCover :src="second" class="size-24 rounded-full" />
  <LpCover seed="Small Hours" class="size-20" />
  <LpCover seed="Field Notes" class="size-20" />
</div>`,
  thumb: `<div class="flex gap-3"><LpCover :src="cover" class="size-20" /><LpCover seed="Small Hours" class="size-20" /></div>`,
} satisfies EntryDef
