import { reactive } from "vue"
import { LpAvatar, LpIdenticon, LpInput, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Identicon",
  description:
    "A face for whatever has no picture: a mirrored pixel pattern and a colour derived from a string. The same seed always draws the same identicon, and the colour stays in a band that reads on dark and light themes. On its own as LpIdenticon, inside LpAvatar through `identicon` (true derives it from `alt`, a string is the seed), and as `identicon()` / `identiconSvg()` for a canvas or a favicon.",
  components: { LpAvatar, LpIdenticon, LpInput, LpSegmented },
  state: () => reactive({ seed: "ada.lovelace", grid: "5" }),
  template: `<div class="flex w-96 flex-col gap-5">
  <LpInput v-model="seed" placeholder="Any string: an id, a name, a key" />
  <div class="flex items-center gap-4">
    <LpAvatar :alt="seed" identicon size="xl" />
    <LpAvatar :alt="seed" identicon size="xl" shape="soft" />
    <LpIdenticon :seed="seed" :grid="Number(grid)" class="size-16 rounded-card" :label="'Identicon for ' + seed" />
    <LpSegmented v-model="grid" :options="[{ value: '5', label: '5' }, { value: '7', label: '7' }]" size="sm" />
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpAvatar v-for="n in 12" :key="n" :alt="'user-' + n" identicon size="md" />
  </div>
  <div class="flex items-center gap-3 text-sm text-muted">
    <LpAvatar alt="Ada Lovelace" size="md" /> Default stays initials
    <LpAvatar alt="Ada Lovelace" identicon fallback="AL" size="md" /> fallback text still wins
  </div>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-3">
  <div class="flex items-center gap-3">
    <LpAvatar :alt="tSeed + '-a'" identicon size="xl" />
    <LpAvatar :alt="tSeed + '-b'" identicon size="xl" shape="soft" />
    <LpAvatar :alt="tSeed + '-c'" identicon size="xl" />
  </div>
  <div class="flex items-center gap-2">
    <LpAvatar v-for="n in 6" :key="n" :alt="tSeed + n" identicon size="sm" />
  </div>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tSeed: "lp" }, { tSeed: "kit" }, { tSeed: "pulse" }] },
} satisfies EntryDef
