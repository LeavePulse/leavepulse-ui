<script setup lang="ts">
/*
 * Keyboard audit of the decor, landing and shell components. One part per
 * page (`?part=`), each between a "before" and an "after" button, so a Tab
 * walk sees exactly the stops the component adds.
 */
import { ref } from "vue"
import {
  LpAgentStatus,
  LpAnimatedBeam,
  LpAppShell,
  LpBentoCard,
  LpBentoGrid,
  LpButton,
  LpDeviceFrame,
  LpDynamicIsland,
  LpHighlight,
  LpImageTrail,
  LpLiquidToggle,
  LpMarquee,
  LpMorphCard,
  LpPattern,
  LpProgressiveBlur,
  LpRadialMenu,
  LpShell,
  LpShellAside,
  LpShellBottom,
  LpShellHeader,
  LpShellMain,
  LpShellSidebar,
  LpSkeletonMorph,
  LpSoundToggle,
  LpStickyScroll,
  LpTerminal,
  LpThemeSwitcher,
} from "../../src"
import LookSwitcher from "../../preview/LookSwitcher.vue"

const part = new URLSearchParams(location.search).get("part") ?? ""

const radialItems = [
  { id: "note", label: "Note", icon: "lucide:sticky-note" },
  { id: "image", label: "Image", icon: "lucide:image" },
  { id: "link", label: "Link", icon: "lucide:link", disabled: true },
  { id: "task", label: "Task", icon: "lucide:square-check" },
]
const picked = ref("")
const clicks = ref<string[]>([])
const view = ref<string | null>("call")
const live = ref(false)
const loading = ref(true)
const steps = [
  { id: "one", title: "Install", description: "Get the agent" },
  { id: "two", title: "Connect", description: "Pair the server" },
  { id: "three", title: "Deploy", description: "Ship it" },
  { id: "four", title: "Watch", description: "See it live" },
]
const shellItems = [
  { id: "/home", label: "Home", icon: "lucide:house", href: "#home" },
  { id: "/servers", label: "Servers", icon: "lucide:server", href: "#servers" },
  { id: "/billing", label: "Billing", icon: "lucide:credit-card", href: "#billing", disabled: true },
  { id: "/admin", label: "Admin", icon: "lucide:shield", children: [{ id: "/admin/users", label: "Users", href: "#users" }, { id: "/admin/logs", label: "Audit log", href: "#logs" }] },
  { id: "/docs", label: "Docs", icon: "lucide:book", href: "#docs" },
]
const shellPath = ref("/servers")
const pixel = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#0bf"/></svg>')
</script>

<template>
  <LpAppShell
    v-if="part === 'topbar'"
    :items="shellItems"
    :path="shellPath"
    layout="topbar"
    scroll="region"
    :ui="{ page: 'max-w-none' }"
    @select="(i) => (shellPath = i.id)"
  >
    <template #logo><span>Brand</span></template>
    <p data-testid="page">Page {{ shellPath }}</p>
    <button type="button" data-testid="in-page">In page</button>
  </LpAppShell>

  <LpShell v-else-if="part === 'shell'" layout="header-first" class="bg-surface-soft" data-testid="frame">
    <LpShellHeader data-testid="header"><button type="button" data-testid="h-btn">Header button</button></LpShellHeader>
    <LpShellSidebar data-testid="sidebar"><nav class="w-52 border-r border-line p-3"><a href="#s" data-testid="s-link">Side link</a></nav></LpShellSidebar>
    <LpShellMain data-testid="main"><div class="p-6"><button type="button" data-testid="m-btn">Main button</button></div></LpShellMain>
    <LpShellAside data-testid="aside"><button type="button" data-testid="a-btn">Aside button</button></LpShellAside>
    <LpShellBottom data-testid="bottom"><button type="button" data-testid="b-btn">Bottom button</button></LpShellBottom>
  </LpShell>

  <div v-else class="flex w-[44rem] flex-col items-start gap-6 p-6">
    <button type="button" data-testid="before">before</button>

    <template v-if="part === 'radial'">
      <div class="grid h-56 w-56 place-items-center">
        <LpRadialMenu :items="radialItems" label="Add" @select="(i) => (picked = i.id)" />
      </div>
      <p data-testid="picked">{{ picked }}</p>
    </template>

    <LpMarquee v-else-if="part === 'marquee'" :duration="4" class="w-96" data-testid="marquee">
      <a href="#alpha">Alpha</a><a href="#beta">Beta</a><span>Gamma</span>
    </LpMarquee>

    <LpTerminal v-else-if="part === 'terminal'" class="w-96" :lines="[{ type: 'command', text: 'echo hi' }, { type: 'output', text: 'hi', tone: 'success' }]" :speed="5" title="shell" data-testid="terminal" />

    <template v-else-if="part === 'island'">
      <LpDynamicIsland :view="view" data-testid="island">
        <template #call>
          <div class="flex items-center gap-2 p-2 text-sm">
            Call
            <button type="button" data-testid="mute" @click="clicks.push('mute')">Mute</button>
            <button type="button" data-testid="hang" @click="clicks.push('hang'), (view = null)">Hang up</button>
          </div>
        </template>
      </LpDynamicIsland>
      <p data-testid="clicks">{{ clicks.join(",") }}</p>
    </template>

    <div v-else-if="part === 'sticky'" class="w-full">
      <LpStickyScroll :steps="steps" data-testid="sticky">
        <template #step="{ step }">
          <h3 class="m-0 text-xl font-semibold">{{ step.title }}</h3>
          <a :href="`#${step.id}`" :data-testid="`step-${step.id}`">Read about {{ step.title }}</a>
        </template>
        <template #media="{ step }"><div class="grid h-48 place-items-center bg-surface-soft">{{ step.title }} shot</div></template>
      </LpStickyScroll>
    </div>

    <LpBentoGrid v-else-if="part === 'bento'" :columns="3" class="w-full">
      <LpBentoCard title="Console" href="#console" :cols="2" data-testid="card-console" />
      <LpBentoCard title="Static" data-testid="card-static" />
      <LpBentoCard title="Metrics" href="#metrics" data-testid="card-metrics" />
    </LpBentoGrid>

    <LpMorphCard v-else-if="part === 'morph'" title="Server details" class="w-72" data-testid="morph">
      <template #card>Open server</template>
      <p>Details body</p>
      <button type="button" data-testid="inside">Inside action</button>
    </LpMorphCard>

    <template v-else-if="part === 'inert'">
      <LpDeviceFrame url="example.net" class="w-96" data-testid="device"><button type="button" data-testid="device-btn">In device</button></LpDeviceFrame>
      <section class="relative isolate h-16 w-96" data-testid="pattern-box"><LpPattern variant="grid" /></section>
      <p>Run it <LpHighlight data-testid="hl">now</LpHighlight> and <LpHighlight variant="circle">here</LpHighlight></p>
      <LpAnimatedBeam :beams="[{ from: 'a', to: 'b' }]" class="flex w-96 justify-between" data-testid="beam"><span data-beam="a">A</span><span data-beam="b">B</span></LpAnimatedBeam>
      <LpImageTrail :images="[pixel]" :spacing="30" size="2rem" class="h-24 w-80 border border-line" data-testid="trail"><button type="button" data-testid="trail-btn">In trail</button></LpImageTrail>
      <div class="relative h-24 w-72 overflow-auto border border-line" data-testid="blur-box">
        <p v-for="n in 10" :key="n" class="px-3 text-sm">Line {{ n }}</p>
        <LpProgressiveBlur side="bottom" size="3rem" class="sticky" />
      </div>
      <LpAgentStatus state="thinking" elapsed data-testid="agent" />
      <LpAgentStatus state="writing" orb-only data-testid="agent-orb" />
    </template>

    <template v-else-if="part === 'liquid'">
      <LpLiquidToggle v-model="live" label="Go live" />
      <p data-testid="live">{{ live }}</p>
    </template>

    <template v-else-if="part === 'skeleton'">
      <LpSkeletonMorph :loading="loading" immediate class="w-72 border border-line" data-testid="skeleton">
        <template #skeleton><div class="lp-skeleton-item h-6 w-40" /></template>
        <div class="flex h-24 items-center gap-2 p-3 text-sm">Loaded <button type="button" data-testid="content-btn">Content action</button></div>
      </LpSkeletonMorph>
      <LpButton size="sm" data-testid="toggle-loading" @click="loading = !loading">Toggle loading</LpButton>
    </template>

    <LpSoundToggle v-else-if="part === 'sound'" />

    <div v-else-if="part === 'look'" class="flex gap-2"><LookSwitcher /><LpThemeSwitcher /></div>

    <button type="button" data-testid="after">after</button>
  </div>
</template>
