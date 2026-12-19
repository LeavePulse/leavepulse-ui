<script setup lang="ts">
/**
 * Preview/demo for the public LpAppShell kit component — the full application
 * frame (rail + header + single scroll region). The shell is `h-dvh` by design,
 * so here it's framed inside a fixed-height rounded card (the `[&>div]:h-full`
 * override lets it fill the frame instead of the viewport) to show it in context
 * without taking over the playground chrome.
 */
import { computed, onBeforeUnmount, ref } from "vue"
import {
  LpAppShell,
  LpAvatar,
  LpBadge,
  LpButton,
  LpCard,
  LpIcon,
  LpSegmented,
  LpStat,
  LpSwitch,
  LpTabs,
  type SidebarItem,
  type SidebarSection,
} from "../../src"

/*
 * A rail with everything a nav row can carry: pages under a page (Servers),
 * a count that ticks while you watch (alerts), a dot with no number (Billing),
 * the keys that open a page, and the rail itself resizable down to icons and
 * pinnable.
 */
const alerts = ref(3)
const tick = setInterval(() => (alerts.value += Math.random() < 0.6 ? 1 : 0), 4000)
onBeforeUnmount(() => clearInterval(tick))

const sections = computed<SidebarSection[]>(() => [
  {
    items: [
      { id: "/", label: "Dashboard", icon: "lucide:layout-dashboard", hotkey: "G D" },
      {
        id: "/servers",
        label: "Servers",
        icon: "lucide:server",
        badge: 12,
        hotkey: "G S",
        children: [
          { id: "/servers/racks", label: "Racks", icon: "lucide:rows-3" },
          { id: "/servers/power", label: "Power", icon: "lucide:zap" },
          { id: "/servers/network", label: "Network", icon: "lucide:network" },
        ],
      },
      { id: "/alerts", label: "Alerts", icon: "lucide:bell", badge: alerts.value },
      { id: "/billing", label: "Billing", icon: "lucide:credit-card", dot: true },
      { id: "/deploys", label: "Deploys", icon: "lucide:rocket", busy: true },
    ],
  },
  {
    title: "Account",
    collapsible: true,
    items: [
      { id: "/team", label: "Team", icon: "lucide:users", badge: 3 },
      { id: "/settings", label: "Settings", icon: "lucide:settings" },
    ],
  },
])

// Drive the active item locally (no router here) — the shell derives the header
// title from it.
const active = ref("/servers")

// Two datacentres, one rail each: the header turns into the switcher between them.
const datacentres = [
  { id: "dc1", label: "Datacentre DC1", icon: "lucide:server" },
  { id: "dc2", label: "Datacentre DC2", icon: "lucide:server-cog" },
]
const datacentre = ref("dc1")
const datacentreLabel = computed(() => datacentres.find((d) => d.id === datacentre.value)?.label ?? "")

const stats = [
  { label: "Servers", value: "12", delta: 2 },
  { label: "Uptime", value: "99.98%", delta: 0.4 },
  { label: "Spend", value: "$248", delta: -12, invert: true },
]

/*
 * The header's moving parts, exercised deliberately.
 *
 * Each section carries a different primary action — one carries none — and the
 * labels differ in length, which is exactly what a translated UI does to a
 * toolbar. Switching sections therefore changes the width of the actions
 * cluster and the height of the title block. The shell eases both instead of
 * re-laying the bar in one frame; flip between sections to watch it.
 */
const section = ref("racks")
const sectionOptions = [
  { value: "racks", label: "Racks" },
  { value: "stock", label: "Stock" },
  { value: "devices", label: "Devices" },
]
const sectionAction = computed(
  () =>
    ({
      racks: "New rack",
      stock: "",
      devices: "Register a new device",
    })[section.value],
)
const sectionSubtitle = computed(
  () =>
    ({
      racks: "LH-NV-DC1 · Novovolynsk",
      stock: "",
      devices: "LH-NV-DC1 · Novovolynsk · 48 units",
    })[section.value],
)
const drawer = ref(false)
// A page that owns the whole region (a canvas) next to padded ones: the shell
// moves the same page between the two, so its state and transitions survive.
const bleed = ref(false)
// The frame's arrangement: the same shell, the same page, a different map of areas.
const layout = ref<"sidebar" | "header-first" | "topbar">("sidebar")
const side = ref<"left" | "right">("left")
const inset = ref(false)
const layouts = [
  { value: "sidebar", label: "Sidebar" },
  { value: "header-first", label: "Header first" },
  { value: "topbar", label: "Top bar" },
]
/*
 * A page without the chrome (onboarding, sign-in): the rail, header and bottom
 * bar slide off their edges and come back. The header can also stay off on
 * phones only, where pages carry their own title; and on Android the drawer
 * opens from a sideways pan anywhere, clear of the system's Back gesture.
 */
const bare = ref(false)
const header = ref<"on" | "desktop" | "off">("on")
const headers = [
  { value: "on", label: "Header" },
  { value: "desktop", label: "Desktop only" },
  { value: "off", label: "No header" },
]
const headerProp = computed(() => (header.value === "on" ? true : header.value === "off" ? false : "desktop"))
const pullAnywhere = ref(false)
/*
 * A phone held sideways (a window under 32rem tall in landscape): the bottom
 * bar stands up as a rail on the rail's side and the page takes back its
 * height; upright, the bar returns. "Bar" keeps it along the bottom.
 */
const landscapeNav = ref<"rail" | "bar">("rail")
const landscapeNavs = [
  { value: "rail", label: "Landscape rail" },
  { value: "bar", label: "Landscape bar" },
]
const sides = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
]
</script>

<template>
  <div class="p-6">
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <LpSegmented v-model="layout" :options="layouts" size="sm" aria-label="Layout" />
      <LpSegmented v-model="side" :options="sides" size="sm" aria-label="Rail side" :disabled="layout === 'topbar'" />
      <LpSwitch v-model="inset" label="Inset" :disabled="layout === 'topbar'" />
      <LpSegmented v-model="header" :options="headers" size="sm" aria-label="Header" />
      <LpSwitch v-model="bare" label="Bare page" />
      <LpSwitch v-model="pullAnywhere" label="Pull from anywhere" />
      <LpSegmented v-model="landscapeNav" :options="landscapeNavs" size="sm" aria-label="Bottom bar on a phone held sideways" />
    </div>
    <div class="h-[640px] overflow-hidden rounded-card border border-line [&>div]:h-full">
      <LpAppShell v-model="active" v-model:open="drawer" v-model:context="datacentre" scroll="region" :layout="layout" :side="side" :inset="inset" :contexts="datacentres" :full-bleed="bleed" :bare="bare" :header="headerProp" :pull-from="pullAnywhere ? 'anywhere' : 'edge'" :sections="sections" resizable pinnable persist="appshell-demo" :compact-hotkey="false" environment="staging" bottom-nav :bottom-nav-landscape="landscapeNav">
        <template #logo="{ compact, context }">
          <span class="flex min-w-0 items-center gap-2 font-semibold text-ink">
            <LpIcon name="lucide:activity" :size="20" class="shrink-0 text-brand" />
            <span v-if="!compact" class="truncate">LeavePulse <span class="font-normal text-muted">{{ context?.id.toUpperCase() }}</span></span>
          </span>
        </template>

        <!-- A title that gains and loses a subtitle: the block changes height,
             and the shell eases it rather than jolting the bar. -->
        <template #header-title>
          <div class="min-w-0">
            <h1 class="truncate text-lg font-semibold leading-tight">{{ datacentreLabel }}</h1>
            <p v-if="sectionSubtitle" class="truncate text-xs text-muted">
              {{ sectionSubtitle }}
            </p>
          </div>
          <!-- Tabs inside the eased title block: their marker still slides,
               the block's own fades leave it alone. -->
          <LpTabs v-model="section" :items="sectionOptions" variant="underline" label="Header section" class="ml-4 max-md:hidden" />
        </template>

        <template #header-actions>
          <!-- The primary action changes with the section — present or absent,
               short label or long. That is what moves everything to its left. -->
          <LpButton v-if="sectionAction" :key="sectionAction" size="sm">
            <LpIcon name="lucide:plus" :size="16" />
            {{ sectionAction }}
          </LpButton>
          <LpButton variant="ghost" size="sm" square aria-label="Search">
            <LpIcon name="lucide:search" :size="18" />
          </LpButton>
          <LpButton variant="ghost" size="sm" square aria-label="Notifications">
            <LpIcon name="lucide:bell" :size="18" />
          </LpButton>
          <LpAvatar alt="Ada Lovelace" size="sm" />
        </template>

        <template #sidebar-footer="{ compact }">
          <div class="flex items-center gap-2 px-1">
            <LpAvatar alt="Ada Lovelace" size="sm" />
            <div v-if="!compact" class="min-w-0">
              <p class="truncate text-sm text-ink">Ada Lovelace</p>
              <p class="truncate text-xs text-muted">admin@leavepulse.io</p>
            </div>
          </div>
        </template>

        <!-- Page body -->
        <div v-if="bare" class="flex min-h-[560px] flex-col items-center justify-center gap-4 text-center">
          <LpIcon name="lucide:qr-code" :size="96" class="text-brand" />
          <h2 class="text-xl font-semibold text-ink">Pair a device</h2>
          <p class="max-w-sm text-sm text-muted">A page with none of the shell's chrome: no rail, header or bottom bar, the safe area kept.</p>
          <LpButton @click="bare = false">Done</LpButton>
        </div>
        <div v-else class="flex flex-col gap-6">
          <LpCard>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="font-semibold text-ink">Header motion</h2>
                <p class="mt-1 text-sm text-muted">
                  Switch sections: the primary action appears, disappears and
                  changes length, and the subtitle comes and goes. The header
                  eases between those sizes instead of snapping.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <LpSwitch v-model="bleed" label="Full bleed" />
                <LpSegmented v-model="section" :options="sectionOptions" size="sm" />
              </div>
            </div>
          </LpCard>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <LpStat
              v-for="s in stats"
              :key="s.label"
              :label="s.label"
              :value="s.value"
              :delta="s.delta"
              :invert-trend="s.invert"
            />
          </div>

          <LpCard>
            <div class="flex items-center justify-between">
              <h2 class="font-semibold text-ink">Recent activity</h2>
              <LpBadge tone="brand">Live</LpBadge>
            </div>
            <p class="mt-2 text-sm text-muted">
              The shell owns the rail, header and the single scroll region — only
              this body scrolls, the rail footer stays pinned. Resize the window
              below the <code>lg</code> breakpoint to see the rail collapse into a
              burger-driven drawer. On a phone the pages run along the bottom;
              turned sideways (a short landscape window) they stand up as a rail
              on the left, and the page gets its height back.
            </p>
          </LpCard>
        </div>
      </LpAppShell>
    </div>
  </div>
</template>
