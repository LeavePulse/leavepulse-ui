import { reactive } from "vue"
import { LpButton, LpIcon, LpLoader, LpProgress, LpSegmented, LpShaderBackdrop, LpSwitch, LpTabs } from "../../../../src"
import { pixelLook } from "../../../../src/look-pixel"
import { graphiteLook } from "../../../../src/look-graphite"
import { ConfigScope } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Look",
  description:
    "How things are drawn, over any theme: an icon set, the motion's character and the variant a component takes when the app names none. `app.use(lpConfig({ look: pixelLook }))` (from `@leavepulse/ui/look-pixel`) draws lucide names with pixelarticons where a pair exists, moves in steps, and makes LpLoader a grid, LpProgress an ascii bar and LpShaderBackdrop a dithered field. The app's code does not change; an explicit prop still wins. `pixelTheme` from the same entry is the palette it was drawn against.\n\n`graphiteLook` (with `graphiteTheme` / `graphiteLightTheme`, both in the theme studio) is a calm working tool: a selected tab, segment or nav row is a lighter fill (`selection: \"fill\"`, the new Look field) rather than a raised card or the brand, buttons, tabs and segments are pills, cards stand on their fill with no border or shadow, and group headings are in sentence case.",
  components: { ConfigScope, LpButton, LpIcon, LpLoader, LpProgress, LpSegmented, LpShaderBackdrop, LpSwitch, LpTabs },
  state: () => reactive({ look: "pixel", looks: [{ value: "default", label: "Default" }, { value: "graphite", label: "Graphite" }, { value: "pixel", label: "Pixel" }], pixelLook, graphiteLook, tab: "a", tabs: [{ value: "a", label: "Overview" }, { value: "b", label: "Activity" }, { value: "c", label: "Reviews" }], value: 42, on: true }),
  template: `<div class="flex w-[34rem] max-w-full flex-col gap-4">
  <LpSegmented v-model="look" :options="looks" size="sm" />
  <ConfigScope :look="look === 'pixel' ? pixelLook : look === 'graphite' ? graphiteLook : undefined">
    <div class="relative flex flex-col gap-4 overflow-hidden rounded-card border border-line p-5">
      <LpShaderBackdrop />
      <div class="relative flex flex-wrap items-center gap-3 text-xl text-ink">
        <LpIcon name="lucide:check" /><LpIcon name="lucide:trash-2" /><LpIcon name="lucide:settings" /><LpIcon name="lucide:search" />
        <LpIcon name="lucide:user" /><LpIcon name="lucide:bell" /><LpIcon name="lucide:folder" /><LpIcon name="lucide:git-branch" />
        <LpIcon name="lucide:x" /><LpIcon name="lucide:refresh-cw" /><LpIcon name="lucide:house" /><LpIcon name="lucide:mail" />
      </div>
      <div class="relative flex items-center gap-4">
        <LpLoader :delay="0" label="Indexing" />
        <LpButton size="sm" @click="value = (value + 23) % 101"><LpIcon name="lucide:plus" class="size-4" />Add</LpButton>
        <LpSwitch v-model="on" label="Live" />
      </div>
      <LpProgress class="relative" :value="value" title="Sync" caption />
      <div class="relative flex flex-wrap items-center gap-3"><LpTabs v-model="tab" :items="tabs" /><LpSegmented v-model="tab" :options="tabs" size="sm" /></div>
    </div>
  </ConfigScope>
</div>`,
  thumb: `<ConfigScope :look="pixelLook"><div class="relative flex h-40 w-72 flex-col justify-end gap-3 overflow-hidden rounded-card border border-line p-3">
  <LpShaderBackdrop />
  <div class="relative flex gap-2 text-lg text-ink"><LpIcon name="lucide:check" /><LpIcon name="lucide:settings" /><LpIcon name="lucide:search" /><LpLoader :delay="0" /></div>
  <LpProgress class="relative" :value="64" caption />
</div></ConfigScope>`,
} satisfies EntryDef
