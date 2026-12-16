import { reactive } from "vue"
import { LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Segmented",
  description:
    "Compact mutually-exclusive control with a sliding pill (reka ToggleGroup). For short option sets where Tabs is too heavy — view/density toggles. icon and/or label per option, a `dot` to ask for attention, `disabled` per option; block stretches it full-width; size sm, md or lg. `multiple` makes it a bar of independent toggles (log levels, chart series): v-model is an array and each segment that is on has its own pill. The pill follows the hovered segment and springs back (`:hover-follow=\"false\"` pins it); a mouse pick hands the arrow keys back to the page. `pill=\"jelly\"` (the default under the soft look) stretches the pill over the old and new segment, front edge first, and lands it with a small wobble. A bar wider than its container fits in two steps, as LpTabs does: the labels give up width to an ellipsis but never below three letters (a short label stays whole), segments with an icon then show the icon alone (label as their name and in a tooltip), then the row scrolls sideways inside the bar with faded edges and the segment that is on kept in view; a bar that fits looks the same as ever.",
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
      levels: ["warn", "error"],
      levelOpts: [
        { value: "debug", label: "Debug" },
        { value: "info", label: "Info" },
        { value: "warn", label: "Warn" },
        { value: "error", label: "Error" },
      ],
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
  <p class="mt-2 text-xs text-muted">In a narrow box: labels ellipsize, icon segments go icon-only, then the row scrolls</p>
  <div class="w-56 rounded-control border border-dashed border-line p-1"><LpSegmented v-model="density" :options="densityOpts" /></div>
  <div class="w-40 rounded-control border border-dashed border-line p-1"><LpSegmented v-model="view" :options="viewOpts" /></div>
  <p class="mt-2 text-xs text-muted">\`pill="jelly"\`: the pill stretches across, then wobbles into place</p>
  <LpSegmented v-model="density" :options="densityOpts" pill="jelly" />
  <p class="mt-2 text-xs text-muted">\`multiple\`: independent toggles, v-model is an array ({{ levels.join(", ") || "none" }})</p>
  <LpSegmented v-model="levels" :options="levelOpts" multiple size="sm" aria-label="Log levels" />
</div>`,
  thumb: `<div class="flex flex-col items-center gap-3">
  <LpSegmented :model-value="tView" :options="viewOpts" />
  <LpSegmented :model-value="tDensity" :options="densityOpts" size="sm" />
</div>`,
  thumbLoop: { every: 1700, frames: [{ tView: "grid", tDensity: "default" }, { tView: "board", tDensity: "comfortable" }, { tView: "list", tDensity: "compact" }] }
} satisfies EntryDef
