<script setup lang="ts">
import { useLpIdle } from "../../src/composables/idle"
import LpMarquee from "../../src/components/LpMarquee.vue"
import LpAnimatedBeam from "../../src/components/LpAnimatedBeam.vue"
import LpShinyText from "../../src/components/LpShinyText.vue"
import LpSkeleton from "../../src/components/LpSkeleton.vue"
import LpStepMark from "../../src/components/LpStepMark.vue"
import LpTimeline from "../../src/components/LpTimeline.vue"
import LpLoader from "../../src/components/LpLoader.vue"
import LpAgentStatus from "../../src/components/LpAgentStatus.vue"

const { setIdle } = useLpIdle()
</script>

<template>
  <div class="flex max-w-xl flex-col gap-4 p-6">
    <div class="flex gap-2">
      <button type="button" @click="setIdle('user', true)">Save power</button>
      <button type="button" @click="setIdle('user', false)">Wake</button>
      <button type="button" @click="setIdle('hidden', true)">Hide</button>
    </div>
    <LpMarquee data-testid="marquee"><span>One</span><span>Two</span><span>Three</span></LpMarquee>
    <LpAnimatedBeam :beams="[{ from: 'a', to: 'b' }]" data-testid="beam">
      <div class="flex justify-between"><div data-beam="a" class="size-8">A</div><div data-beam="b" class="size-8">B</div></div>
    </LpAnimatedBeam>
    <LpShinyText>Shiny</LpShinyText>
    <LpSkeleton class="h-4 w-24" />
    <LpStepMark status="running" />
    <LpTimeline :items="[{ id: '1', title: 'Built' }]" pending="Deploying" />
    <LpLoader :delay="0" data-testid="loader" />
    <LpAgentStatus state="thinking" data-testid="agent" />
    <div class="h-[150vh]" />
    <LpMarquee data-testid="marquee-below"><span>Below</span></LpMarquee>
    <LpAnimatedBeam :beams="[{ from: 'c', to: 'd' }]" data-testid="beam-below">
      <div class="flex justify-between"><div data-beam="c" class="size-8">C</div><div data-beam="d" class="size-8">D</div></div>
    </LpAnimatedBeam>
  </div>
</template>
