<script setup lang="ts">
import { LpAnimatedBeam, LpBentoCard, LpBentoGrid, LpDeviceFrame, LpHighlight, LpMarquee, LpMorphCard, LpPattern, LpTerminal } from "../../src"
</script>

<template>
  <div class="flex w-[40rem] flex-col gap-6 p-6">
    <LpMarquee :duration="10"><span>Alpha</span><span>Beta</span></LpMarquee>
    <section class="relative isolate h-20"><LpPattern variant="grid" /></section>
    <LpBentoGrid :columns="3"><LpBentoCard title="Wide" :cols="2" /><LpBentoCard title="Small" /></LpBentoGrid>
    <LpDeviceFrame url="example.net"><div class="h-10" /></LpDeviceFrame>
    <p>Run it <LpHighlight>now</LpHighlight></p>
    <LpTerminal :lines="[{ type: 'command', text: 'echo hi' }, { type: 'output', text: 'hi', tone: 'success' }]" :speed="5" />
    <LpAnimatedBeam :beams="[{ from: 'a', to: 'b' }]" class="flex justify-between"><span data-beam="a">A</span><span data-beam="b">B</span></LpAnimatedBeam>
    <LpMorphCard title="Server details"><template #card>Open server</template><p>Details body</p></LpMorphCard>
  </div>
</template>
