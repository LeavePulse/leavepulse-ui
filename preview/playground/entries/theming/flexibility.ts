import { computed, reactive, toRefs } from "vue"
import { LpBadge, LpButton, LpConfigProvider, LpObjectRow, LpSegmented, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Defaults for a section",
  description:
    "`lpConfig({ defaults })` gives components props where they are not written, for the whole app; LpConfigProvider does it for a section, over the app's. Below, one section turns its rows and buttons dense without a prop on any of them.\n\n- Order: the prop on the component, the nearest provider, the ones around it, the app, the component's own default. Keys are the ones `ui` uses (`objectRow`, `button`).\n- `LpObjectRow`: `size=\"xs\"` is a 32px line (44px under a finger), `actions-wrap` moves the actions under a text they would squeeze, `wrap` lets long texts wrap.\n- `data-lp-text=\"wrap\"` on an element does the same for every text inside that the kit cuts with `lp-cut`; `lpConfig({ text })` for the app.\n- A component carries its `data-size`, `data-variant` and `data-tone`, so the app's CSS can follow them.",
  components: { LpBadge, LpButton, LpConfigProvider, LpObjectRow, LpSegmented, LpSwitch },
  state: () => {
    const s = reactive({ size: "xs", wrap: true, narrow: true })
    const config = computed(() => ({ defaults: { objectRow: { size: s.size, wrap: s.wrap, actionsWrap: true }, button: { size: s.size === "xs" ? "xs" : "sm" } } }))
    return reactive({ ...toRefs(s), config })
  },
  template: `<div class="flex w-full max-w-lg flex-col gap-4">
  <div class="flex flex-wrap items-center gap-4">
    <LpSegmented v-model="size" size="sm" :options="['xs', 'sm', 'md', 'lg'].map((value) => ({ value, label: value }))" aria-label="Row size" />
    <LpSwitch v-model="wrap" label="Wrap" />
    <LpSwitch v-model="narrow" label="Narrow" />
  </div>
  <LpConfigProvider :config="config">
    <div class="rounded-card bg-surface-raised p-2" :class="narrow ? 'w-72 max-w-full' : ''">
      <LpObjectRow icon="lucide:server" title="survival-01.eu-central" sub="Frankfurt · backed up an hour ago" interactive>
        <template #actions><LpButton variant="soft">Restart</LpButton><LpButton variant="ghost">Console</LpButton></template>
      </LpObjectRow>
      <LpObjectRow icon="lucide:server" title="creative-02" sub="Helsinki" value="61 %" interactive />
      <LpObjectRow icon="lucide:server" size="lg" title="This row says lg itself" interactive />
    </div>
  </LpConfigProvider>
</div>`,
  thumbState: false,
  thumb: `<div class="w-64"><LpObjectRow size="xs" icon="lucide:server" title="survival-01" value="34 %" /><LpObjectRow size="xs" icon="lucide:server" title="creative-02" value="61 %" /></div>`,
} satisfies EntryDef
