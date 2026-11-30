import { reactive } from "vue"
import { LpButton, LpDropzone, LpPagination, LpSelect, LpSwitch, pseudoLocalize } from "../../../../src"
import { PseudoScope } from "../../support/looks"
import type { EntryDef } from "../shared"

export default {
  name: "Pseudo-locale",
  description:
    "A development switch for translations: `lpConfig({ pseudoLocale: true })` shows every kit label accented, about a third longer and in brackets. Plain English left on screen never went through the labels; a clipped bracket is truncation; a label that overflows here will overflow in German. `pseudoLocalize(text)` does the same to an app's own strings and leaves `{placeholders}`, `%s` and tags alone.",
  components: { PseudoScope, LpSelect, LpDropzone, LpPagination, LpSwitch, LpButton },
  state: () => reactive({ on: true, value: undefined, page: 3, sample: pseudoLocalize("Welcome back, {name}") }),
  template: `<div class="flex w-[28rem] flex-col gap-4">
  <label class="flex items-center gap-2 text-sm text-muted"><LpSwitch v-model="on" /> Pseudo-locale</label>
  <PseudoScope :on="on">
    <div class="flex flex-col gap-4">
      <LpSelect v-model="value" :options="[{ value: 'eu', label: 'Europe' }, { value: 'na', label: 'North America' }]" class="w-48" />
      <LpDropzone links title="Drop files here" hint="App text stays English: it is not a kit label" class="h-36" />
      <LpPagination v-model:page="page" :total="120" :page-size="10" />
    </div>
  </PseudoScope>
  <p class="font-mono text-xs text-muted">pseudoLocalize("Welcome back, {name}") → {{ sample }}</p>
</div>`,
  thumb: `<PseudoScope :on="tOn">
  <div class="flex w-64 flex-col gap-3">
    <LpSelect :options="[{ value: 'a', label: 'A' }]" class="w-full" />
    <LpPagination :page="2" :total="50" :page-size="10" :siblings="0" />
  </div>
</PseudoScope>`,
  thumbLoop: { every: 1800, frames: [{ tOn: false }, { tOn: true }] },
} satisfies EntryDef
