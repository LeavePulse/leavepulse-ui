import { markRaw, reactive, ref } from "vue"
import { LpButton, LpSegmented, LpSidebar, LpSidebarAccount, LpSidebarCard, LpSidebarMeta, LpSwitch } from "../../../../src"
import type { AppUpdate } from "../../../../src"
import type { EntryDef } from "../shared"

/* A stand-in for useAppUpdate(): "Restart" here only clears the flag. */
function fakeUpdate(): AppUpdate {
  const pending = ref(true)
  return markRaw({
    pending,
    restored: ref(false),
    check: async () => {},
    reloadNow: () => {
      pending.value = false
    },
  })
}

const sections = [
  {
    items: [
      { id: "home", label: "Home", icon: "lucide:house" },
      { id: "locations", label: "Locations", icon: "lucide:globe", badge: 64 },
      { id: "split", label: "Split tunnel", icon: "lucide:split" },
    ],
  },
  {
    title: "Devices",
    badge: 3,
    action: { label: "Add a device", onSelect: () => {} },
    items: [
      { id: "laptop", label: "This laptop", icon: "lucide:laptop" },
      { id: "phone", label: "Phone", icon: "lucide:smartphone", dot: true },
    ],
  },
  {
    title: "Account",
    action: { label: "Invite someone", icon: "lucide:user-plus", onSelect: () => {} },
    items: [
      { id: "plan", label: "Plan and billing", icon: "lucide:credit-card" },
      { id: "settings", label: "Settings", icon: "lucide:settings" },
    ],
  },
]

const accountItems = [
  { label: "Account", icon: "lucide:user" },
  { label: "Settings", icon: "lucide:settings" },
]

export default {
  name: "Small app sidebar",
  description:
    "A sidebar for an app with a handful of pages (a VPN, a small tool), filled the way the bigger apps fill theirs, in one width and folded to icons.\n\n- Header: without a #header slot the rail shows the app's name and initial, from `title` or `lpConfig({ app: { name, icon } })`, instead of an empty band.\n- `#top`: between the header and the nav, outside its scroll, an `LpSidebarCard`: an icon with a status light, a title, a line under it and one control. Folded it is the icon and its light, the rest in a tooltip.\n- Sections: `badge` at a heading's end, `action` a \"+\" that shows on hover (always on touch), and an icon under the group when folded.\n- `size=\"lg\"`: taller rows and more air for a short nav; `sm` packs a long one.\n- `#actions`, then the footer: `LpSidebarAccount` (avatar, name, plan, a menu with the app's items, Help, Restart to update and Sign out, the version at its foot) and `LpSidebarMeta` (version, \"Update ready\" while `useAppUpdate` has one waiting, help).\n- Folding never remounts these blocks: the rail eases its width, the words fade and clip, the icons stay where the rows' icons are.",
  components: { LpSidebar, LpSidebarCard, LpSidebarAccount, LpSidebarMeta, LpSwitch, LpButton, LpSegmented },
  state: () =>
    reactive({
      active: "home",
      connected: true,
      size: "lg",
      sizes: [
        { value: "sm", label: "sm" },
        { value: "md", label: "md" },
        { value: "lg", label: "lg" },
      ],
      sections,
      accountItems,
      update: fakeUpdate(),
    }),
  template: `<div class="flex w-full flex-col gap-3">
  <div class="flex flex-wrap items-center gap-4">
    <LpSegmented v-model="size" :options="sizes" size="sm" aria-label="Row size" />
    <label class="flex items-center gap-2 text-xs text-muted"><LpSwitch :model-value="update.pending.value" @update:model-value="(on) => (update.pending.value = on)" /> An update waits</label>
  </div>
  <div class="flex w-full flex-col gap-4 lg:flex-row">
    <div v-for="folded in [false, true]" :key="String(folded)" class="flex h-[36rem] min-w-0 flex-1 overflow-hidden rounded-card border border-line bg-surface">
      <LpSidebar
        v-model="active"
        :sections="sections"
        :size="size"
        :compact="folded || undefined"
        title="Pulse VPN"
        :resizable="!folded"
        :persist="folded ? undefined : 'preview-small-app'"
        class="shrink-0"
      >
        <template #top>
          <LpSidebarCard
            :icon="connected ? 'lucide:shield-check' : 'lucide:shield-off'"
            :icon-tone="connected ? 'success' : 'neutral'"
            :title="connected ? 'Connected' : 'Not connected'"
            :sub="connected ? 'Frankfurt · 24 ms' : 'Your traffic is not protected'"
            :status="connected ? 'online' : 'offline'"
            :status-label="connected ? 'Protected' : 'Unprotected'"
          >
            <template #trailing><LpSwitch v-model="connected" aria-label="Connection" /></template>
          </LpSidebarCard>
        </template>
        <template #actions="{ compact }">
          <LpButton variant="soft" size="sm" icon="lucide:zap" :class="compact ? '' : 'w-full justify-start'" :aria-label="compact ? 'Quick connect' : undefined">{{ compact ? '' : 'Quick connect' }}</LpButton>
        </template>
        <template #footer>
          <LpSidebarAccount
            name="Mira Kovač"
            sub="Plus · until 12 May"
            :items="accountItems"
            version="2.4.1"
            :update="update"
            help="https://example.com/help"
            @sign-out="() => {}"
          />
          <LpSidebarMeta version="2.4.1" :update="update" help="https://example.com/help" class="mt-1" />
        </template>
      </LpSidebar>
      <div class="flex min-w-0 flex-1 flex-col gap-3 p-5">
        <p class="text-base font-semibold capitalize text-ink">{{ active }}</p>
        <div class="h-24 rounded-card border border-line bg-surface-soft" />
        <div class="flex-1 rounded-card border border-line bg-surface-soft" />
      </div>
    </div>
  </div>
</div>`,
  thumb: `<div class="flex h-48 w-56 overflow-hidden rounded-card border border-line bg-surface">
  <LpSidebar :model-value="'home'" :sections="[{ items: [
    { id: 'home', label: 'Home', icon: 'lucide:house' },
    { id: 'locations', label: 'Locations', icon: 'lucide:globe' },
  ] }]" title="Pulse VPN" width="14rem" :divider="false">
    <template #top>
      <LpSidebarCard icon="lucide:shield-check" icon-tone="success" title="Connected" sub="Frankfurt" status="online" />
    </template>
  </LpSidebar>
</div>`,
} satisfies EntryDef
