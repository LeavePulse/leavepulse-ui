import { reactive } from "vue"
import { LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Segmented",
  description:
    "Compact mutually-exclusive control with a sliding pill (reka ToggleGroup). For short option sets where Tabs is too heavy — view/density toggles. icon and/or label per option, a `dot` to ask for attention, `disabled` per option; block stretches it full-width; size sm, md or lg. The pill follows the hovered segment and springs back (`:hover-follow=\"false\"` pins it); a mouse pick hands the arrow keys back to the page.",
  components: { LpSegmented },
  state: () =>
    reactive({
      view: "list",
      density: "default",
      viewOpts: [
        { value: "list", icon: "lucide:list", label: "List" },
        { value: "grid", icon: "lucide:layout-grid", label: "Grid" },
        { value: "board", icon: "lucide:columns-3", label: "Board" },
      ],
      inboxOpts: [
        { value: "all", label: "All" },
        { value: "unread", label: "Unread", dot: true },
        { value: "archived", label: "Archived", disabled: true },
      ],
      inbox: "all",
      densityOpts: [
        { value: "compact", label: "Compact" },
        { value: "default", label: "Default" },
        { value: "comfortable", label: "Comfortable" },
      ],
    }),
  template: `<div class="flex flex-col items-start gap-3">
  <LpSegmented v-model="view" :options="viewOpts" />
  <LpSegmented v-model="density" :options="densityOpts" size="sm" />
  <LpSegmented v-model="view" :options="viewOpts" block class="w-80" />
  <LpSegmented v-model="inbox" :options="inboxOpts" size="lg" />
  <LpSegmented v-model="inbox" :options="inboxOpts" :hover-follow="false" />
</div>`,
  thumb: `<div class="flex flex-col items-center gap-3">
  <LpSegmented :model-value="tView" :options="viewOpts" />
  <LpSegmented :model-value="tDensity" :options="densityOpts" size="sm" />
</div>`,
  thumbLoop: { every: 1700, frames: [{ tView: "grid", tDensity: "default" }, { tView: "board", tDensity: "comfortable" }, { tView: "list", tDensity: "compact" }] }
} satisfies EntryDef
