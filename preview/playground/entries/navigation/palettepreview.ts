import { reactive } from "vue"
import { LpBadge, LpButton, LpKeys, LpPaletteFacts, LpPaletteHeader, LpPalettePreview, LpPaletteStats, LpPaletteSwatches } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "PalettePreview",
  description:
    "Blocks for CommandPalette's `#preview` slot, so an app's previews match the kit and each other without restyling the same eyebrow, title and rows.\n\n- `LpPalettePreview` spaces its children and brings them in one after another.\n- `LpPaletteHeader` is the eyebrow, title, subtitle and lead with a picture (falls back like Avatar) or an icon.\n- `LpPaletteFacts` lists label and value rows with an icon or colour dot, `current` marking the one in effect.\n- `LpPaletteStats` shows figures as tiles that count (NumberFlow) or roll (RollingText) when they change.\n- `LpPaletteSwatches` shows a theme's colours on its own surface; `LpKeys` draws a combo as keycaps.\n- Highlight: inside the palette, the slot's `highlight(text)` marks the typed words (positive terms only), and the blocks take its result wherever they take text.\n- They work outside the palette too. Press the button to see values change in place.",
  components: { LpPalettePreview, LpPaletteHeader, LpPaletteFacts, LpPaletteStats, LpPaletteSwatches, LpKeys, LpButton, LpBadge },
  state: () => {
    const s: any = reactive({
      downloads: 1250000,
      follows: 8400,
      version: "2.4.1",
      enabled: true,
      bump: () => {
        s.downloads += 13500
        s.follows += 37
        s.version = s.version === "2.4.1" ? "2.5.0" : "2.4.1"
        s.enabled = !s.enabled
      },
    })
    return s
  },
  template: `<div class="flex flex-col gap-4">
  <div class="w-full max-w-sm rounded-card border border-line bg-surface-raised p-5">
    <LpPalettePreview>
      <LpPaletteHeader
        eyebrow="Modrinth"
        title="Sodium"
        subtitle="by CaffeineMC"
        :image="{ src: '/missing-icon.png', fallback: 'So' }"
        lead="A modern rendering engine that greatly improves frame rates and stutter."
      >
        <LpBadge tone="neutral">Optimization</LpBadge>
        <LpBadge :tone="enabled ? 'success' : 'warning'" dot>{{ enabled ? "Enabled" : "Disabled" }}</LpBadge>
      </LpPaletteHeader>
      <LpPaletteStats :items="[{ label: 'Downloads', value: downloads, compact: true }, { label: 'Follows', value: follows }]" />
      <LpPaletteFacts
        title="Details"
        :items="[
          { icon: 'lucide:tag', label: 'Latest', value: version, mono: true },
          { icon: 'lucide:box', label: 'Instance', value: 'Survival', current: true },
          { color: '#5865f2', label: 'Accent', value: '#5865F2', mono: true },
        ]"
      />
      <LpPaletteSwatches label="Onyx" background="#0b0d10" :colors="['#151a20', '#eef2f5', '#8a96a3', '#00bcff', '#39e58c', '#f0b35a']" />
      <LpKeys combo="Ctrl+Shift+M" label="from anywhere" />
      <LpKeys combo="G I" label="go to instances" size="sm" />
    </LpPalettePreview>
  </div>
  <LpButton variant="outline" class="w-fit" @click="bump">Change the values</LpButton>
</div>`,
  thumb: `<div class="w-72 rounded-card border border-line bg-surface-raised p-3">
  <LpPalettePreview>
    <LpPaletteHeader eyebrow="Modrinth" title="Sodium" subtitle="by CaffeineMC" :image="{ src: '', fallback: 'So' }" />
    <LpPaletteStats :items="[{ label: 'Downloads', value: tDownloads, compact: true }, { label: 'Follows', value: tFollows }]" />
  </LpPalettePreview>
</div>`,
  thumbLoop: { every: 1900, frames: [{ tDownloads: 1250000, tFollows: 8400 }, { tDownloads: 1362000, tFollows: 8437 }, { tDownloads: 1471000, tFollows: 8474 }] },
} satisfies EntryDef
