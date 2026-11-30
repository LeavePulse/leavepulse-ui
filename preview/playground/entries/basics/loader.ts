import { reactive } from "vue"
import { LpButton, LpLoader, LpSegmented, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Loader",
  description:
    "The kit's loading indicator: spinner, dots, an indeterminate bar or a 3×3 grid lit corner to corner, in four sizes (`inline` follows the font) and the kit tones. It waits `delay` ms before appearing, so a fast load shows nothing, and stays `minVisible` ms once shown, so it never blinks. role=\"status\" with a polite label; under reduced motion it breathes instead of moving. With a default slot it is a placeholder that swaps to the content when `active` goes off.",
  components: { LpLoader, LpButton, LpSwitch, LpSegmented },
  state: () =>
    reactive({
      loading: false,
      slow: true,
      tone: "brand",
      tones: [
        { value: "current", label: "current" },
        { value: "brand", label: "brand" },
        { value: "action", label: "action" },
        { value: "muted", label: "muted" },
      ],
      timer: 0 as ReturnType<typeof setTimeout> | 0,
      reload(this: { loading: boolean; slow: boolean; timer: ReturnType<typeof setTimeout> | 0 }) {
        clearTimeout(this.timer)
        this.loading = true
        // A fast load (80 ms) never shows the loader at all; a slow one does.
        this.timer = setTimeout(() => { this.loading = false }, this.slow ? 1600 : 80)
      },
    }),
  template: `<div class="flex w-full max-w-xl flex-col gap-6">
  <div class="flex flex-wrap items-center gap-6">
    <LpLoader size="sm" :tone="tone" />
    <LpLoader :tone="tone" track />
    <LpLoader size="lg" :tone="tone" />
    <LpLoader variant="dots" :tone="tone" />
    <LpLoader variant="dots" size="lg" :tone="tone" label="Connecting" />
    <LpLoader variant="grid" :tone="tone" />
    <LpLoader variant="grid" size="lg" :tone="tone" label="Indexing" />
    <span class="text-lg text-ink">Syncing <LpLoader size="inline" :delay="0" /></span>
  </div>
  <LpLoader variant="bar" :tone="tone" label="Fetching servers" />
  <LpSegmented v-model="tone" :options="tones" size="sm" />

  <div class="flex flex-col gap-3 rounded-card border border-line p-4">
    <div class="flex items-center gap-3">
      <LpButton size="sm" variant="soft" @click="reload()">Reload</LpButton>
      <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="slow" /> Slow response</label>
    </div>
    <LpLoader :active="loading" variant="dots" tone="brand" label="Loading servers">
      <ul class="flex flex-col gap-1 text-sm text-ink">
        <li>nevery-1 · 12 containers</li>
        <li>nevery-2 · 9 containers</li>
      </ul>
    </LpLoader>
  </div>
</div>`,
  thumb: `<div class="flex w-64 flex-col items-center gap-6">
  <div class="flex items-center gap-6">
    <LpLoader :delay="0" tone="brand" size="lg" track />
    <LpLoader :delay="0" variant="dots" tone="action" size="lg" />
    <LpLoader :delay="0" variant="grid" tone="brand" size="lg" />
  </div>
  <LpLoader :delay="0" variant="bar" tone="brand" label="Fetching servers" />
</div>`,
} satisfies EntryDef
