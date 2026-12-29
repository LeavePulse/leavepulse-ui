import { reactive } from "vue"
import { LpAvatar, LpBadge, LpButton, LpIcon, LpSwitch, LpSidebar } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Sidebar",
  description:
    "App-shell side navigation: icon and label items, labelled sections, badge counts, a sliding brand pill for the active item, a loading skeleton, and header/footer/actions slots (logo, user chip, logout).\n\n- Active item: v-model binds the active id; pass `isActive` for router prefix-matching.\n- Menu: items can carry a `menu` for a right-click context menu, headed by the item's label and icon (`menuTitle` overrides, \"\" drops it).\n- Hover: `hoverFollow` makes the pill glide under the hovered item as in Tabs; it is off by default, since a tall nav the pointer keeps crossing would flicker (on in the panel example).\n- Loading: the skeleton is an LpSkeleton layout.\n- Phones: `responsive` + v-model:open swap the rail for a swipe-to-close drawer (the burger button below opens it).\n- `variant=\"panel\"` boxes it as a card for a nav that sits inside a page (a settings index, a table picker) rather than along the shell edge.\n- Search: `searchable` puts a filter above the items, matching the label and any `keywords`, dropping sections that match nothing and opening folded groups while a query is on (try `invoice`).\n- Links: an item with `to` renders the configured link component (\"Button docs\" in the panel example navigates through the preview's router).\n- Labelled rail: `compact` with `compact-labels` makes each row a tile, its icon over a short label, in an 84px rail (LpAppShell forwards `compact-labels`): a nav of ten to twenty sections reads without hovering for names.\n- State: an item's `status` puts a light on the corner of its icon (\"Server\" in the panel example), with the word in the compact card and for a screen reader.\n- Mirrors the cabinet/profile sidebars in the apps.",
  components: { LpSidebar, LpAvatar, LpBadge, LpButton, LpIcon, LpSwitch },
  state: () =>
    reactive({
      active: "overview",
      section: "server",
      loading: false,
      open: false,
      pageSections: [
        {
          items: [
            { id: "server", label: "Server", icon: "lucide:server", badge: 2, status: { state: "online" } },
            { id: "logs", label: "Logs", icon: "lucide:scroll-text" },
            { id: "economy", label: "Economy", icon: "lucide:coins", badge: 5 },
            { id: "docs", label: "Button docs", icon: "lucide:book-open", to: "/component/button" },
          ],
        },
      ],
      sections: [
        {
          items: [
            { id: "overview", label: "Overview", icon: "lucide:layout-dashboard" },
            {
              id: "servers",
              label: "Servers",
              icon: "lucide:server",
              badge: 12,
              menu: [
                { label: "Open in new tab", icon: "lucide:external-link" },
                { label: "Pin", icon: "lucide:pin" },
              ],
            },
            { id: "metrics", label: "Metrics", icon: "lucide:activity" },
          ],
        },
        {
          title: "Workspace",
          items: [
            { id: "logs", label: "Logs", icon: "lucide:scroll-text", badge: "3" },
            { id: "billing", label: "Billing", icon: "lucide:credit-card", keywords: ["invoice", "payment"] },
            { id: "settings", label: "Settings", icon: "lucide:settings" },
          ],
        },
      ],
    }),
  template: `<div class="flex w-full flex-col gap-3">
  <div class="flex items-center gap-4">
    <label class="flex items-center gap-2 text-xs text-muted">
      <LpSwitch v-model="loading" /> Loading
    </label>
    <LpButton variant="soft" size="sm" @click="open = true">
      <LpIcon name="lucide:menu" :size="16" /> Open drawer (mobile)
    </LpButton>
  </div>
  <!-- An app frame: the rail along the left edge, the page it drives beside it. -->
  <div class="flex h-[28rem] w-full overflow-hidden rounded-card border border-line bg-surface">
    <LpSidebar
      v-model="active"
      v-model:open="open"
      persist="preview-sidebar"
      searchable
      responsive
      mobile-breakpoint="sm"
      :sections="sections"
      :loading="loading"
    >
      <template #header>
        <div class="flex items-center gap-2 px-1 py-1 font-semibold text-ink">
          <span class="grid size-8 place-items-center rounded-lg bg-brand text-ink-inverse">
            <LpIcon name="lucide:server" :size="18" />
          </span>
          LeavePulse
        </div>
      </template>
      <template #actions>
        <LpButton variant="soft" size="sm" class="w-full justify-start">
          <LpIcon name="lucide:plus" :size="16" /> New server
        </LpButton>
      </template>
      <template #footer>
        <div class="flex items-center gap-3 px-1">
          <LpAvatar size="sm" fallback="SA" />
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-ink">System Admin</p>
            <p class="truncate text-xs text-muted">admin@leavepulse.io</p>
          </div>
        </div>
        <LpButton variant="ghost" size="sm" class="mt-1 w-full justify-start">
          <LpIcon name="lucide:log-out" :size="16" /> Sign out
        </LpButton>
      </template>
    </LpSidebar>
    <div class="flex min-w-0 flex-1 flex-col gap-4 p-6">
      <p class="text-lg font-semibold capitalize text-ink">{{ active }}</p>
      <div class="grid grid-cols-3 gap-3">
        <div v-for="n in 3" :key="n" class="h-20 rounded-card border border-line bg-surface-soft" />
      </div>
      <div class="flex-1 rounded-card border border-line bg-surface-soft" />
    </div>
  </div>

  <!-- variant="panel": the same nav inside a page, boxed on all four sides and
       rounded, sitting next to the content it drives. -->
  <div class="flex w-full flex-col gap-4 sm:flex-row">
    <LpSidebar v-model="active" :sections="sections" compact compact-labels :resizable="false" class="shrink-0" />
    <LpSidebar v-model="section" variant="panel" width="14rem" :sections="pageSections" hover-follow class="shrink-0" />
    <div class="flex min-h-48 flex-1 flex-col gap-3 rounded-card border border-line bg-surface-soft p-5">
      <p class="text-base font-semibold capitalize text-ink">{{ section }}</p>
      <p class="text-sm text-muted">Settings for this section sit here, next to the nav that picks them.</p>
    </div>
  </div>
</div>`,
  thumb: `<LpSidebar
  :model-value="tPage"
  variant="panel"
  width="13rem"
  :sections="[{ items: [
    { id: 'server', label: 'Server', icon: 'lucide:server', badge: 2 },
    { id: 'logs', label: 'Logs', icon: 'lucide:scroll-text' },
    { id: 'economy', label: 'Economy', icon: 'lucide:coins', badge: 5 },
  ] }]"
/>`,
  thumbLoop: { every: 1500, frames: [{ tPage: "server" }, { tPage: "logs" }, { tPage: "economy" }] }
} satisfies EntryDef
