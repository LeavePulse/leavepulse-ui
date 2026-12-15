import { reactive } from "vue"
import { LpButton, LpNumberFlow, LpRollingText, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Number Flow / Rolling Text",
  description:
    "A figure that travels to its new value, and text that moves aside for its replacement. Both exist so a change is visible as a change — in place, an updated value tells the reader nothing about where it came from. LpRollingText keeps spaces at the edge of the part that rolls (\"3 / 20\" stays \"3 / 20\"), whatever `white-space` the text around it has.",
  components: { LpNumberFlow, LpRollingText, LpButton, LpSegmented },
  state: () =>
    reactive({
      n: 10000,
      money: 8420.5,
      statuses: ["operational", "degraded", "maintenance", "down"],
      si: 0,
      status: "operational",
      mode: "slide",
      modes: [
        { value: "slide", label: "slide" },
        { value: "flip", label: "flip" },
      ],
    }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-10">
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-baseline gap-6">
      <LpNumberFlow class="font-mono text-4xl font-medium text-ink" :value="n" grouped />
      <LpNumberFlow class="font-mono text-4xl font-medium text-brand" :value="n" compact />
      <LpNumberFlow class="font-mono text-2xl text-muted-strong" :value="money" prefix="€" :decimals="2" grouped />
      <LpNumberFlow class="font-mono text-2xl text-ink" :value="n" grouped motion="pop" />
    </div>
    <div class="flex flex-wrap gap-2">
      <LpButton size="sm" variant="soft" @click="n = 10000; money = 8420.5">10k</LpButton>
      <LpButton size="sm" variant="soft" @click="n = 100000; money = 24980.75">100k</LpButton>
      <LpButton size="sm" variant="soft" @click="n = 1000000; money = 512300.4">1M</LpButton>
      <LpButton size="sm" variant="soft" @click="n = 42; money = 19.99">42</LpButton>
    </div>
    <p class="text-xs text-muted">
      The distance is covered in one beat — stepping by +1 from 10k to 1M would
      take a month. \`compact\` abbreviates; without it the figure stays exact. \`motion="pop"\` lands at once and pops in only the changed digits, from below as it grows, above as it shrinks.
    </p>
  </div>

  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-6">
      <LpRollingText
        class="font-mono text-2xl font-medium text-ink"
        :value="status"
        :mode="mode"
        align="start"
      />
      <LpSegmented v-model="mode" :options="modes" size="sm" />
    </div>
    <div>
      <LpButton
        size="sm"
        variant="soft"
        @click="si = (si + 1) % statuses.length; status = statuses[si]"
      >
        Next status
      </LpButton>
    </div>
    <p class="text-xs text-muted">
      slide reads as a reel advancing; flip as one object showing another side.
      Both are used in LpPie's centre — hover its slices to see them together.
    </p>
  </div>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-2">
  <LpNumberFlow class="font-mono text-3xl font-medium text-ink" :value="tCount" grouped />
  <LpRollingText class="font-mono text-lg text-muted-strong" :value="tWord" />
</div>`,
  thumbLoop: { every: 1900, frames: [{ tCount: 1250000, tWord: "operational" }, { tCount: 1318402, tWord: "degraded" }, { tCount: 1402977, tWord: "recovering" }] }
} satisfies EntryDef
