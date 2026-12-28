<script setup lang="ts">
import { computed, ref } from "vue"
import { LpAlert, LpApp, LpBadge, LpButton, LpConfigProvider, LpDataList, LpFrame, LpModal, LpObjectRow, LpPersonRow, LpPlayerButton, LpRadioGroup, LpCheckboxGroup, LpSkeleton, LpSegmented, LpStickyScroll, LpSwitch, LpTabs, usePrefersReducedMotion, type LpConfig } from "../../src"

/* What an app can bend (docs/flex.md), each knob on the address so a test starts from a clean page. */
const query = new URLSearchParams(location.search)
const level = ref((query.get("level") ?? undefined) as "full" | "calm" | "off" | "system" | undefined)
const speed = ref(Number(query.get("speed") ?? 1))
const size = ref<"xs" | "sm" | "lg">("sm")
const text = ref<LpConfig["text"]>()
const open = ref(false)
const picked = ref("a")
const config = computed<LpConfig>(() => ({
  text: text.value,
  motion: level.value || speed.value !== 1 ? { level: level.value, speed: speed.value } : undefined,
  defaults: query.has("defaults") ? { button: { size: size.value }, objectRow: { size: "xs" }, badge: { size: "sm" } } : undefined,
  ui: query.has("ui") ? { segmented: { item: "px-7 opacity-90" } } : undefined,
}))
const calm = usePrefersReducedMotion()
const choices = [{ value: "a", label: "Choice one" }, { value: "b", label: "Choice two", description: "With a second line" }]
const several = ref<string[]>([])
const months = Array.from({ length: 8 }, (_, i) => ({ value: `m${i + 1}`, label: `Month ${i + 1}` }))
const month = ref("m8")
const room = query.has("narrow") ? "w-80" : "w-[44rem]"
const long = "A server name that goes on for much longer than the row it stands in has room for"
Object.assign(window, { flex: { level, speed, size, text } })
</script>

<template>
  <LpApp :config="config">
    <div class="flex w-96 flex-col gap-4 p-4">
      <p data-testid="calm">{{ calm }}</p>
      <div data-testid="moving" class="size-4 bg-brand transition-opacity duration-300 motion-reduce:transition-none" />
      <div data-testid="token" class="size-4 bg-brand transition-opacity duration-(--duration-slow)" />
      <LpButton data-testid="modal" @click="open = true">Open</LpButton>
      <LpModal v-model:open="open" title="A layer"><LpButton data-testid="in-layer">In the layer</LpButton></LpModal>
      <LpFrame title="Another document" class="h-20 w-full"><div class="frame-moving size-4 transition-opacity duration-300 motion-reduce:transition-none" /></LpFrame>

      <LpButton data-testid="plain">Plain</LpButton>
      <LpButton data-testid="written" size="lg">Written</LpButton>
      <LpConfigProvider :config="{ defaults: { button: { size: 'xs', variant: 'soft' } } }">
        <LpButton data-testid="section">Section</LpButton>
        <LpConfigProvider :config="{ defaults: { button: { size: 'lg' } } }"><LpButton data-testid="inner">Inner</LpButton></LpConfigProvider>
      </LpConfigProvider>
      <LpAlert title="The kit's own button" dismissible data-testid="alert" />
      <LpBadge data-testid="badge" tone="success">Badge</LpBadge>

      <LpSegmented v-model="picked" data-testid="segmented" :options="[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]" aria-label="Pick" :ui="query.has('mine') ? { item: 'opacity-70' } : undefined" />
      <LpSwitch label="Switch" />
      <LpTabs :items="[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]" model-value="a" :ui="query.has('mine') ? { trigger: 'opacity-70' } : undefined" data-testid="tabs" />
      <LpStickyScroll v-if="query.has('sticky')" :steps="[{ id: 'one', title: 'One' }, { id: 'two', title: 'Two' }]" :ui="{ step: 'opacity-100' }" />
    </div>

    <div v-if="query.has('choices')" class="flex w-[30rem] flex-col gap-4 p-4" data-testid="choices">
      <LpRadioGroup v-model="picked" variant="cards" :options="choices" marker="letter" aria-label="Cards with marks" />
      <LpRadioGroup v-model="picked" variant="cards" :options="choices" aria-label="Cards" />
      <LpRadioGroup v-model="picked" :options="choices" aria-label="List" />
      <LpCheckboxGroup v-model="several" variant="cards" :options="choices" aria-label="Several" />
      <LpDataList data-testid="facts" class="w-80" :items="[{ label: 'Region', value: 'Frankfurt' }, { label: 'Address', value: '10.0.0.1', mono: true }]" />
      <LpFrame title="Facts in a frame" class="w-80"><LpDataList data-testid="facts" class="w-80" :items="[{ label: 'Region', value: 'Frankfurt' }, { label: 'Address', value: '10.0.0.1', mono: true }]" /></LpFrame>
      <LpPlayerButton action="play" size="lg" />
      <LpPlayerButton action="rate" />
      <LpPlayerButton action="queue" variant="side" />
      <LpSkeleton :ui="{ root: 'animate-none' }" class="h-4 w-20" />
    </div>
    <div v-if="query.has('late')" class="late flex flex-col items-start gap-6 p-4" style="font-family: Late, sans-serif">
      <div :class="room"><LpSegmented v-model="month" data-testid="late-segmented" :options="months" aria-label="Month" /></div>
      <div :class="room"><LpTabs v-model="month" data-testid="late-tabs" :items="months" /></div>
    </div>

    <div class="flex w-72 flex-col" data-testid="rows">
      <LpObjectRow data-testid="row" icon="lucide:server" :title="long" :sub="long" interactive>
        <template #actions><LpButton size="sm">Restart it</LpButton><LpButton size="sm">Console</LpButton></template>
      </LpObjectRow>
      <LpObjectRow data-testid="row-wrap" icon="lucide:server" :title="long" :sub="long" wrap actions-wrap interactive>
        <template #actions><LpButton size="sm">Restart it</LpButton><LpButton size="sm">Console</LpButton></template>
      </LpObjectRow>
      <LpObjectRow data-testid="row-short" title="ab" actions-wrap><template #actions><LpButton size="sm">Go</LpButton></template></LpObjectRow>
      <LpObjectRow data-testid="row-xs" size="xs" icon="lucide:server" title="Dense" interactive />
      <LpPersonRow data-testid="person" name="Mira" />
      <div data-lp-text="wrap"><LpObjectRow data-testid="row-section" :title="long" /><LpObjectRow data-testid="row-cut" :wrap="false" :title="long" /></div>
    </div>
  </LpApp>
</template>
