import { reactive } from "vue"
import videoSample from "../../../assets/video-backdrop-sample.webm"
import { LpMediaGallery, type LightboxItem } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "MediaGallery",
  description:
    "Thumbnail grid that opens into the Lightbox.\n\n- Grid: `columns` takes a number or a per-breakpoint object; `max` caps the grid and badges the last tile with the remainder, which opens at the first hidden image.\n- Video: an item with `kind: \"video\"`, or an address ending in .mp4, .webm and so on, shows its `poster` or first frame under a play badge and its length, and plays in LpVideoPlayer inside the lightbox. Zoom and rotation are left out for it, a drag on its bar never pages, Space plays from anywhere, and paging away stops it.\n- Spoilers: an item marked `spoiler` arrives covered; one click uncovers it, a second opens it, and while covered it stays out of the lightbox so paging cannot land on it.\n- Items are LightboxItem, so a set passes straight through.\n- Menu: `itemMenu(item, index)` gives a thumbnail a right-click menu headed by its title and picture (a covered spoiler shows neither); the first grid has one.\n- Texts come from `labels` (\"mediaGallery\" scope).",
  components: { LpMediaGallery },
  state: () => {
    const plate = (label: string, from: string, to: string, w = 1200, h = 800) =>
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle"
 font-family="Inter,system-ui,sans-serif" font-size="${Math.round(h / 6)}" font-weight="700"
 fill="rgba(255,255,255,.92)">${label}</text></svg>`,
      )

    return reactive({
      shots: [
        { src: plate("1", "#5865F2", "#8b5cf6"), title: "spawn.png", description: "1200 × 800" },
        { src: videoSample, title: "flyover.webm", description: "A video: plays in the lightbox" },
        { src: plate("2", "#eb459e", "#f0b35a"), title: "nether.png", description: "1200 × 800" },
        { src: plate("3", "#39e58c", "#00bcff"), title: "base.png", description: "1200 × 800" },
        { src: plate("4", "#f0b35a", "#eb459e"), title: "end.png", description: "1200 × 800" },
        { src: plate("5", "#00bcff", "#5865F2"), title: "farm.png", description: "1200 × 800" },
        { src: plate("6", "#8b5cf6", "#39e58c"), title: "portal.png", description: "1200 × 800" },
        { src: plate("7", "#ff6b6b", "#feca57"), title: "mesa.png", description: "1200 × 800" },
      ] as LightboxItem[],
      mixed: [
        { src: plate("1", "#5865F2", "#8b5cf6"), title: "spawn.png" },
        { src: plate("2", "#eb459e", "#f0b35a"), title: "ending.png", spoiler: true },
        { src: plate("3", "#39e58c", "#00bcff"), title: "base.png" },
        { src: plate("4", "#f0b35a", "#eb459e"), title: "boss.png", spoiler: true },
      ] as LightboxItem[],
    })
  },
  template: `<div class="flex flex-col gap-6">
  <div>
    <p class="mb-2 text-xs text-muted">columns=3 — click any tile</p>
    <div class="w-[420px] max-w-full">
      <LpMediaGallery
        :items="shots"
        :columns="3"
        :item-menu="() => [
          { label: 'Download', icon: 'lucide:download', shortcut: 'Ctrl+S' },
          { label: 'Copy link', icon: 'lucide:link' },
          { label: 'Delete', icon: 'lucide:trash-2', danger: true, separatorBefore: true },
        ]"
      />
    </div>
  </div>

  <div>
    <p class="mb-2 text-xs text-muted">max=4 — the last tile counts the rest and opens at image 5</p>
    <div class="w-[420px] max-w-full">
      <LpMediaGallery :items="shots" :columns="4" :max="4" />
    </div>
  </div>

  <div>
    <p class="mb-2 text-xs text-muted">
      spoiler — a covered tile takes one click to uncover and a second to open; a
      covered image is kept out of the lightbox entirely, so paging cannot walk into one
    </p>
    <div class="w-[420px] max-w-full">
      <LpMediaGallery :items="mixed" :columns="4" />
    </div>
  </div>

  <div>
    <p class="mb-2 text-xs text-muted">aspect="video", gap=1, responsive columns</p>
    <div class="w-[420px] max-w-full">
      <LpMediaGallery :items="shots.slice(0, 4)" :columns="{ base: 1, sm: 2 }" aspect="video" :gap="1" />
    </div>
  </div>
</div>`,
  thumb: `<div class="w-64">
  <LpMediaGallery :items="shots" :columns="4" :max="4" :openable="false" />
</div>`,
} satisfies EntryDef
