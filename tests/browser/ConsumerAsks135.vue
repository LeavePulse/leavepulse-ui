<script setup lang="ts">
import { computed, ref, watch } from "vue"
import {
  applyTheme, dark, graphite, graphiteLight, light, LpAppShell, LpButton, LpChart, LpCommandPalette, LpCopyButton, LpDrawer, LpFilterBar, LpLightbox, LpInput,
  LpModal, LpFormField, LpObjectRow, LpOtpInput, LpObjectRowGroup, LpPersonRow,
  LpPipeline, LpRadio, LpRadioGroup, LpSection, LpSegmented, LpStepper, LpStickyScroll, LpSwap, LpTable, LpTabs, provideLpConfig, useTheme, type FilterBarValue,
} from "../../src"
import { graphiteLook } from "../../src/look-graphite"

const params = new URLSearchParams(location.search)
const part = params.get("part") ?? "rows"
const look = params.get("look") === "graphite"
const lit = params.get("mode") === "light"
applyTheme(look ? (lit ? graphiteLight : graphite) : lit ? light : dark)
if (look) provideLpConfig({ look: graphiteLook })
if (part === "modal" && params.has("dressed")) provideLpConfig({ ui: { modal: { panel: "rounded-none", title: "uppercase", footer: "border-t" } } })

const period = ref("week")
const periods = [{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]
const tab = ref("day")
const presses = ref(0)
const needle = ref("")

const network = ref("lan")
const loader = ref("a")
const server = ref("a")
const current = ref(1)

const modal = ref(params.has("open"))
const step = ref(1)
const late = params.get("late")
const filled = ref(true)
watch(step, () => {
  if (late === null) return
  filled.value = false
  setTimeout(() => (filled.value = true), 160 + Number(late))
}, { flush: "sync" })
const lines = computed(() => (step.value === 3 ? 1 : 30))

const columns = [
  { key: "name", label: "Server" },
  { key: "owner", label: "Owner" },
  { key: "state", label: "State" },
  { key: "cores", label: "Cores", align: "right" as const, list: "label" as const },
  { key: "region", label: "Region" },
]
const servers = [
  { name: "fra-01", owner: "Anya", team: "Infrastructure", state: "online", cores: 32, region: "Frankfurt" },
  { name: "fra-02 with a long name", owner: "Max", team: "Billing", state: "degraded", cores: 16, region: "Frankfurt" },
]

const search = ref("")
const picked = ref<FilterBarValue>({})
const filters = [
  { key: "state", label: "State", inline: true, options: [{ value: "on", label: "Online" }, { value: "off", label: "Offline" }] },
  { key: "region", label: "Region", inline: true, options: [{ value: "fra", label: "Frankfurt" }, { value: "waw", label: "Warsaw" }] },
]

const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`)
const series = [
  { name: "Requests", data: labels.map((_, i) => 40 + 25 * Math.sin(i / 3)) },
  { name: "Errors", data: labels.map((_, i) => 30 + 20 * Math.cos(i / 4)) },
]

const steps = [
  { key: "a", label: "Build", status: "success" as const, description: "Image built and signed", meta: "42 s" },
  { key: "b", label: "Test", status: "running" as const, description: "Three suites of five are green" },
  { key: "c", label: "Release", status: "pending" as const, description: "Waits for an approval" },
]
const tour = [
  { id: "create", title: "Create a server", description: "Pick a game, a version and a region. It is up in a minute." },
  { id: "mods", title: "Add mods", description: "Search the catalogue, press Install, restart when it suits you." },
  { id: "invite", title: "Invite your friends", description: "Share the address, or let them join from the launcher." },
]
const hue: Record<string, number> = { create: 200, mods: 150, invite: 30 }
const shares = [["On", "Off", "Automatic"], ["All", "Installed", "Updates available"], ["A", "Configuration", "Networks and routes", "B", "C"]]
const over = params.get("over")
const side = (params.get("side") ?? "bottom") as "bottom" | "right" | "top" | "left"
if (part === "window") document.documentElement.style.setProperty("--lp-window-top", params.get("bar") ?? "40px")
const headerHeight = ref<string | number | undefined>(params.get("header") ?? undefined)
Object.assign(window, { asks: { headerHeight, step, current, setSystem: (first: boolean) => useTheme().setSystem(first ? { light, dark } : { light: dark, dark: light }) } })
</script>

<template>
  <LpAppShell v-if="part === 'shell'" :items="[{ id: '/a', label: 'Alpha', icon: 'lucide:house' }, { id: '/b', label: 'Beta', icon: 'lucide:box' }]" path="/a" title="Console" :header-height="headerHeight">
    <template #header-actions><LpButton size="sm" variant="ghost">Save</LpButton></template>
    <div style="height: 2000px">
      <div data-test-sticky class="sticky border-b border-line bg-surface-soft" style="top: var(--lp-shell-top)">Sticky bar</div>
      Page
    </div>
    <template #logo><b>Brand</b></template>
    <template #aside><p>Side</p></template>
  </LpAppShell>

  <div v-else class="flex min-h-dvh flex-col gap-6 bg-surface p-4 text-ink">
    <template v-if="part === 'segmented'">
      <LpSegmented v-model="period" :options="periods" aria-label="Period" data-test="segmented" />
      <LpTabs v-model="tab" :items="periods" variant="contained" label="Tabs" data-test="tabs" />
      <div class="rounded-card bg-surface-raised p-4"><LpSegmented v-model="period" :options="periods" aria-label="Period on a card" /></div>
    </template>

    <template v-if="part === 'rows'">
      <LpObjectRowGroup label="Rows">
        <LpObjectRow data-test="hint-only" icon="lucide:server" title="Hint only" sub="No value" value-hint="measured an hour ago" />
        <LpObjectRow data-test="both" icon="lucide:server" title="Value and hint" value="42 ms" value-hint="p95" />
        <LpObjectRow data-test="opens" icon="lucide:server" title="Opens a page" sub="Region Frankfurt" value="3" chevron @select="presses++" />
        <LpPersonRow name="THEROER" handle="@theroer" chevron @select="presses++" />
        <LpObjectRow icon="lucide:server" title="Opens, with a button" chevron @select="presses++"><template #actions><LpButton size="sm" variant="ghost">Restart</LpButton></template></LpObjectRow>
      </LpObjectRowGroup>
      <output data-test="presses">{{ presses }}</output>
    </template>

    <template v-if="part === 'section'">
      <LpSection title="Servers" description="All of them"><p data-test="body">Body in the default slot</p></LpSection>
      <p>After</p>
    </template>

    <template v-if="part === 'modal'">
      <LpButton @click="modal = true">Open</LpButton>
      <LpModal v-model:open="modal" title="Set up" drawer-below="sm" :scroll-key="step" :ui="params.has('dressed') ? { footer: 'justify-start', body: 'font-mono', panel: 'border-brand' } : undefined">
        <template v-if="params.has('dressed')" #actions><LpButton size="sm" variant="ghost" data-test="action" @click="presses++">Reset</LpButton></template>
        <p v-for="n in lines" :key="n" class="py-1">Step {{ step }}, line {{ n }}</p>
        <template #footer><LpButton data-test="next" @click="step = (step % 3) + 1">Next</LpButton></template>
      </LpModal>
    </template>

    <template v-if="part === 'chart'">
      <LpChart data-test="chart" title="Notes" :labels="labels" :series="series" :height="260" :annotations="[{ at: 5, label: 'Release 2.4' }, { at: 14, label: 'Rolled back' }]" />
      <LpChart data-test="marks" title="Marks" :labels="labels" :series="series" :height="220" :markers="[{ at: 8, label: 'Deploy' }]" :thresholds="[{ value: 55, label: 'Budget' }]" :bands="[{ from: 16, to: 20, label: 'Maintenance' }]" />
      <div v-if="params.has('low')" style="height: 1600px" />
      <LpChart data-test="low" title="Further down" type="area" :labels="labels" :series="series" :height="220" />
      <LpChart data-test="low-bars" title="Bars further down" type="bar" :labels="labels" :series="series" :height="220" />
    </template>

    <template v-if="part === 'table'">
      <LpTable data-test="table" :columns="columns" :rows="servers" row-key="name" layout="list">
        <template #cell-owner="{ row }"><div class="flex flex-col leading-tight"><span>{{ row.owner }}</span><span class="text-xs text-muted">{{ row.team }}</span></div></template>
      </LpTable>
    </template>

    <template v-if="part === 'shares'">
      <LpSegmented v-for="(set, i) in shares" :key="i" block :data-shares="i" aria-label="Shares" :model-value="set[0]" :options="set.map((v) => ({ value: v, label: v }))" />
    </template>

    <template v-if="part === 'code'">
      <LpOtpInput label="Code from the app" hint="It changes every 30 seconds" required />
      <LpFormField label="Backup code"><LpOtpInput alphanumeric :length="8" /></LpFormField>
      <LpOtpInput aria-label="Unseen name" />
    </template>

    <template v-if="part === 'theme'">
      <LpCopyButton value="x" label="Copy the key" />
      <LpCopyButton value="y" />
    </template>

    <template v-if="part === 'swap'">
      <div class="h-[500px]">Above</div>
      <LpSwap :swap-key="step" :direction="params.has('slide') ? 'forward' : 'none'" :disabled="params.has('still')"><div class="bg-surface-soft" :style="{ height: !filled ? '0px' : params.has('shrink') && step === 2 ? '150px' : '700px' }">Section {{ step }}</div></LpSwap>
      <p>Below</p>
    </template>

    <template v-if="part === 'window'">
      <div data-lp-window-bar class="fixed inset-x-0 top-0 flex h-10 items-center border-b border-line bg-surface-raised px-3"><button type="button" data-test="minimise" @click="presses++">Minimise</button></div>
      <output data-test="presses" class="mt-10">{{ presses }}</output>
      <LpModal v-if="over === 'modal' || over === 'sheet'" v-model:open="modal" title="Long" :drawer-below="over === 'sheet' ? 'sm' : undefined"><p v-for="n in 60" :key="n">Line {{ n }}</p></LpModal>
      <LpDrawer v-if="over === 'drawer'" v-model:open="modal" title="Drawer" :direction="side" :snap-points="params.has('snaps') ? [0.5, 1] : undefined" :fit="params.has('fit')" :size="params.has('full') ? 'full' : undefined"><p v-for="n in 60" :key="n">Line {{ n }}</p></LpDrawer>
      <LpCommandPalette v-if="over === 'palette'" v-model:open="modal" :commands="[{ id: 'a', label: 'Alpha' }]" />
      <LpLightbox v-if="over === 'lightbox'" v-model:open="modal" :items="[{ src: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22900%22 height=%22900%22/%3E' }]" />
    </template>

    <template v-if="part === 'marks'">
      <LpInput v-model="needle" label="Find" />
      <LpTable :layout="params.has('list') ? 'list' : 'table'" :rows="servers.filter((row) => row.name.includes(needle))" row-key="name" :columns="[{ key: 'name', label: 'File' }, { key: 'owner', label: 'Owner' }]" />
      <LpButton data-test="beyond">Beyond</LpButton>
    </template>

    <template v-if="part === 'heads'">
      <LpTable v-for="density in (['compact', 'comfortable'] as const)" :key="density" :data-test="density" :density="density" :rows="servers" row-key="name" :columns="[
        { key: 'name', label: 'File', sortable: true },
        { key: 'owner', label: 'Plain' },
        { key: 'state', label: 'Funnel', sortable: true, filterable: true },
        { key: 'team', label: 'Middle', align: 'center', sortable: true },
        { key: 'region', label: 'Right plain', align: 'right' },
        { key: 'cores', label: 'Size', align: 'right', sortable: true },
      ]" />
    </template>

    <template v-if="part === 'filters'">
      <LpFilterBar v-model:search="search" v-model="picked" :filters="filters" data-test="filters" />
    </template>

    <template v-if="part === 'steps'">
      <LpStepper :steps="[{ label: 'Account' }, { label: 'Plan' }, { label: 'Pay' }]" :current="1" data-test="stepper" />
      <LpStepper :steps="[{ label: 'Account' }, { label: 'Plan' }]" :current="1" :labels="{ completed: 'ready', current: 'you are here' }" data-test="stepper-own" />
      <LpPipeline :steps="steps" orientation="horizontal" data-test="pipeline" />
    </template>

    <template v-if="part === 'wizard'">
      <LpStepper :steps="[{ label: 'Account' }, { label: 'Payment details' }, { label: 'Pay' }, { label: 'Done' }]" :current="current" data-test="wizard" />
    </template>

    <template v-if="part === 'choice'">
      <LpRadioGroup v-model="network" activation-mode="manual" aria-label="Network" data-test="manual" :options="[{ value: 'lan', label: 'LAN' }, { value: 'vpn', label: 'VPN' }, { value: 'off', label: 'Off', disabled: true }, { value: 'web', label: 'Web' }]" />
      <LpButton>Between</LpButton>
      <LpRadioGroup v-model="loader" activation-mode="manual" aria-label="Loader" data-test="children"><LpRadio v-for="v in ['a', 'b', 'c']" :key="v" :value="v" :label="v" /></LpRadioGroup>
      <LpButton>Between</LpButton>
      <LpObjectRowGroup v-model="server" activation-mode="manual" label="Server" data-test="rows"><LpObjectRow v-for="v in ['a', 'b', 'c']" :key="v" :option="v" :title="`Server ${v}`" /></LpObjectRowGroup>
      <LpButton>Between</LpButton>
      <LpRadioGroup v-model="loader" aria-label="As before" data-test="automatic" :options="['a', 'b', 'c'].map((value) => ({ value, label: value }))" />
    </template>

    <template v-if="part === 'sticky'">
      <LpStickyScroll :steps="tour" data-test="sticky" :phone="params.has('phone') ? 'pinned' : undefined">
        <template #media="{ step: s }"><div class="grid h-44 place-items-center font-semibold text-white" :style="{ background: `hsl(${hue[s.id]} 60% 40%)`, height: params.has('uneven') ? `${[120, 300, 160][tour.findIndex((t) => t.id === s.id)]}px` : undefined }">{{ s.title }}</div></template>
      </LpStickyScroll>
      <div style="height: 60vh" />
    </template>
  </div>
</template>
