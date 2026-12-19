import { reactive } from "vue"
import { LpButton, LpSkeleton, LpTabs } from "../../../../src"
import { tabItems, bottomTabItems } from "../shared"
import type { EntryDef } from "../shared"

export default {
  name: "Tabs",
  description:
    "Tabs with a sliding indicator and animated panels.\n\n- Variants: `variant=\"plain\"` drops the bar chrome for nav rows; `variant=\"bottom\"` is a phone's bottom navigation (equal-share tabs, icon over label, a sliding bar along the top edge, safe-area padding), where an item's `dot` flags a tab that wants a look and `label` names the tab list.\n- Overflow into More: `overflow=\"more\"` moves the tabs that do not fit, in order, into a \"More\" button at the end of the row, labels and counts kept; when the open tab is one of them, More wears its name and the marker (drag the corner of the dashed box below). Prefer it to `compact`, which leaves a row of bare icons.\n- Overflow: by default a row wider than its container scrolls sideways (an LpScrollStrip: the wheel, a mouse drag and edge buttons reach the tabs past the edge, the clipped edges fade) and keeps the active tab in view (the narrow box below). A mouse picks a tab on click, so a drag across the row does not pick the tab it started on.\n- Hover: by default the marker glides under the hovered tab; `:hover-follow=\"false\"` (the row under the full-width one) pins it to the selected one for a dense header the pointer keeps crossing, and hover then only tints the tab.\n- Items: an item can carry a `badge` count (rolls when it changes), be `disabled` (skipped by arrows and hover), and take a right-click `menu` headed by its label.\n- Without v-model the tabs pick the first enabled item when `items` arrive late or the current one disappears (the row with \"Reload items\").\n- Jelly: `pill=\"jelly\"` (the default under the soft look) stretches the marker over the old and new tab, its front edge first, then lands it with a small wobble; the underline and bottom bars stretch the same way.\n- `#trailing`: content at the end of the row (a filter, an action, a status) shares the tabs' bar; under `variant=\"underline\"` the baseline runs the whole row, under the trailing content too, and with `overflow=\"more\"` the tabs count what it leaves them. Parts `bar` and `trailing`.\n- Vertical: `orientation=\"vertical\"` stacks the tabs in a column with the `#panel` beside it, the sections list of a master-detail page; Up and Down move between them, the marker slides along the column (a bar at its start edge under `underline`), a count sits at the row's end, and `#tab` draws a row of its own (the dot and the fill count below). `horizontal-below=\"md\"` turns the column back into the scrolling strip above the panel on a phone.",
  components: { LpTabs, LpButton, LpSkeleton },
  state: () => {
    const loaded = () => [
      {
        value: "open",
        label: "Open",
        icon: "lucide:circle-dot",
        badge: 12,
        menu: [
          { label: "Mark all read", icon: "lucide:check-check" },
          { label: "Copy link", icon: "lucide:link", shortcut: "Ctrl+L" },
        ],
      },
      { value: "review", label: "In review", icon: "lucide:eye", badge: 3 },
      { value: "archived", label: "Archived", icon: "lucide:archive", disabled: true },
    ]
    const s = reactive({
      tab: "a",
      items: tabItems,
      nav: "home",
      navItems: bottomTabItems,
      many: "people",
      manyItems: [
        { value: "people", label: "People", badge: 24 },
        { value: "roles", label: "Roles" },
        { value: "quotas", label: "Quotas" },
        { value: "keycards", label: "Keycards", badge: 3 },
        { value: "applications", label: "Applications" },
        { value: "salary", label: "Salary" },
        { value: "wards", label: "Wards" },
      ],
      section: "support",
      sections: [
        { value: "support", label: "Support", icon: "lucide:life-buoy", badge: 4, fill: "12/15" },
        { value: "events", label: "Events", icon: "lucide:calendar", dot: true, fill: "7/10" },
        { value: "moderation", label: "Moderation", icon: "lucide:shield", fill: "9/9" },
        { value: "media", label: "Media", icon: "lucide:image", fill: "2/6" },
      ],
      late: [] as ReturnType<typeof loaded>,
      reload() {
        s.late = []
        setTimeout(() => (s.late = loaded()), 700)
      },
      bump() {
        const first = s.late[0]
        if (first) first.badge = (first.badge ?? 0) + 1
      },
    })
    s.reload()
    return s
  },
  template: `<div class="flex w-full max-w-2xl flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    <div class="flex h-11 w-[360px] max-w-full items-center">
      <LpSkeleton v-if="!late.length" class="h-[42px] w-full" />
      <LpTabs v-show="late.length" :items="late" />
    </div>
    <LpButton size="sm" variant="ghost" :loading="!late.length" @click="reload">Reload items</LpButton>
    <LpButton size="sm" variant="ghost" :disabled="!late.length" @click="bump">+1 open</LpButton>
  </div>
  <LpTabs v-model="tab" :items="items" />
  <div class="w-[180px] rounded-control border border-dashed border-line p-2">
    <LpTabs v-model="tab" :items="items" />
  </div>
  <div class="min-w-[12rem] max-w-full resize-x overflow-hidden rounded-control border border-dashed border-line p-2" style="width: 26rem" data-testid="tabs-more-box">
    <LpTabs v-model="many" :items="manyItems" overflow="more" label="Branch" />
  </div>
  <LpTabs v-model="tab" :items="items" block />
  <LpTabs v-model="tab" :items="items" :hover-follow="false" />
  <LpTabs v-model="tab" :items="items" variant="plain" />
  <LpTabs v-model="tab" :items="items" variant="plain" accent />
  <LpTabs v-model="tab" :items="items" pill="jelly" />
  <LpTabs v-model="tab" :items="items" variant="underline" pill="jelly" />
  <LpTabs v-model="section" :items="sections" orientation="vertical" horizontal-below="md" variant="plain" accent label="Branches" data-testid="tabs-vertical">
    <template #panel="{ value }"><div class="rounded-card border border-line p-4 text-sm text-muted">Branch: {{ value }}</div></template>
  </LpTabs>
  <LpTabs v-model="section" :items="sections" orientation="vertical" variant="underline" label="Branches, underline">
    <template #tab="{ item, active }">
      <span class="relative z-10 flex w-full items-center gap-2">
        <span :class="active ? 'text-ink' : ''">{{ item.label }}</span>
        <span v-if="item.dot" class="size-1.5 rounded-full bg-danger" />
        <span class="ms-auto text-xs tabular-nums text-muted">{{ item.fill }}</span>
      </span>
    </template>
    <template #panel="{ value }"><div class="p-2 text-sm text-muted">Branch: {{ value }}</div></template>
  </LpTabs>
  <div class="flex h-48 w-[360px] max-w-full flex-col overflow-hidden rounded-card border border-line">
    <div class="flex-1 p-3 text-sm text-muted">Page: {{ nav }}</div>
    <LpTabs v-model="nav" :items="navItems" variant="bottom" accent label="Main" />
  </div>
</div>`,
  thumb: `<div class="flex w-72 flex-col gap-3">
  <LpTabs :model-value="tTab" :items="items" />
  <div class="overflow-hidden rounded-card border border-line">
    <LpTabs :model-value="tNav" :items="navItems" variant="bottom" accent label="Main" />
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tTab: "a", tNav: "inbox" }, { tTab: "b", tNav: "search" }, { tTab: "a", tNav: "settings" }, { tTab: "b", tNav: "home" }] }
} satisfies EntryDef
