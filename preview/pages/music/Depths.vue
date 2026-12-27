<script setup lang="ts">
/* One part, the volume, changed at each of the three depths every part has. */
import { LpButton, LpCodeBlock, LpPlayerControls, type AudioPlayer } from "../../../src"
import Knob from "./Knob.vue"

defineProps<{ player: AudioPlayer }>()
const VARIANTS = ["popover", "row", "slide", "button"] as const
const READY = `<LpPlayerBar :tools="[{ action: 'volume', variant: 'row' }, 'queue']" />`
const INSIDE = `<LpPlayerBar>
  <template #volume-panel="{ volume, muted, setVolume }">
    <Knob v-bind="{ volume, muted, setVolume }" />
  </template>
</LpPlayerBar>`
const WHOLE = `<LpPlayerBar>
  <template #volume="{ volume, muted, setVolume }">
    <LpButton v-for="level in [25, 50, 75, 100]" ... @click="setVolume(level / 100)" />
  </template>
</LpPlayerBar>`
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-3">
    <div class="flex min-w-0 flex-col gap-3">
      <h3 class="font-semibold text-ink">A ready look</h3>
      <div class="flex h-20 flex-wrap items-center gap-x-4">
        <LpPlayerControls v-for="variant in VARIANTS" :key="variant" :player="player" :items="[{ action: 'volume', variant }]" :data-variant="variant" />
      </div>
      <LpCodeBlock lang="html" :model-value="READY" locked wrap />
    </div>
    <div class="flex min-w-0 flex-col gap-3">
      <h3 class="font-semibold text-ink">Your own inside</h3>
      <div class="flex h-20 items-center">
        <LpPlayerControls :player="player" :items="['volume']" data-variant="inside">
          <template #volume-panel="{ volume, muted, setVolume }">
            <div class="flex items-center gap-3 p-1">
              <Knob :volume="volume" :muted="muted" :set-volume="setVolume" />
              <div class="grid grid-cols-2 gap-1"><LpButton v-for="level in [25, 50, 75, 100]" :key="level" size="sm" variant="muted" class="tabular-nums" @click="setVolume(level / 100)">{{ level }}</LpButton></div>
            </div>
          </template>
        </LpPlayerControls>
      </div>
      <LpCodeBlock lang="html" :model-value="INSIDE" locked wrap />
    </div>
    <div class="flex min-w-0 flex-col gap-3">
      <h3 class="font-semibold text-ink">Yours from top to bottom</h3>
      <div class="flex h-20 items-center">
        <LpPlayerControls :player="player" :items="['volume']" data-variant="whole">
          <template #volume="{ volume, muted, setVolume }">
            <LpButton v-for="level in [25, 50, 75, 100]" :key="level" size="sm" variant="muted" class="min-w-11 rounded-pill tabular-nums any-pointer-coarse:h-11" :aria-pressed="!muted && Math.abs(volume * 100 - level) < 1" :class="!muted && Math.abs(volume * 100 - level) < 1 ? 'bg-brand-soft text-ink' : ''" @click="setVolume(level / 100)">{{ level }}</LpButton>
          </template>
        </LpPlayerControls>
      </div>
      <LpCodeBlock lang="html" :model-value="WHOLE" locked wrap />
    </div>
  </div>
</template>
