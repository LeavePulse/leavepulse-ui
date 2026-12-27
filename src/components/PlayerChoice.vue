<script setup lang="ts">
/* The speed or the repeat mode of a music player as a menu, as a popup of the app's own, side by side, or a press at a time; loaded only where a player shows it. */
import { computed, ref } from "vue"
import { usePlayerWheel } from "../composables/usePlayerWheel"
import LpButton from "./LpButton.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpPopover from "./LpPopover.vue"
import LpSegmented from "./LpSegmented.vue"
import { RATES, rateItems, repeatItems } from "./playerMenus"
import { playerScope, type PlayerLook, type PlayerScope, type PlayerSlot } from "./playerParts"
import type { PlayerLabels } from "./playerProp"
import SteadyText from "./SteadyText.vue"

defineOptions({ inheritAttrs: false })
const props = defineProps<{ kind: "rate" | "repeat"; look: PlayerLook; scope: PlayerScope; text: PlayerLabels; label: string; buttonClass?: string; disabled?: boolean }>()
const slots = defineSlots<{ default?(): unknown; panel?: PlayerSlot }>()

const player = props.scope.player
const items = computed(() => (props.kind === "rate" ? rateItems : repeatItems)({ player, text: props.text }))
const open = ref(false)
const inside = playerScope(player, { show: props.scope.show, close: () => void (open.value = false) })

/** The next speed up or down; round again for a press, never for the wheel. */
function step(by: 1 | -1, round = false): boolean {
  const rate = player.rate.value
  const next = by > 0 ? RATES.find((one) => one > rate + 0.005) : [...RATES].reverse().find((one) => one < rate - 0.005)
  if (next === undefined && !round) return false
  player.setRate(next ?? RATES[0])
  return true
}
let turned = 0
const wheel = usePlayerWheel("rate", props.scope, (steps) => {
  if (props.kind !== "rate") return false
  // A touchpad's fine steps make a whole one of five.
  turned = Math.sign(turned) === -Math.sign(steps) ? steps : turned + steps
  if (Math.abs(turned) < 0.99) return true
  const by = turned > 0 ? 1 : -1
  turned = 0
  return step(by)
})
const button = computed(() => ({
  variant: "muted" as const,
  class: [props.buttonClass, props.kind === "rate" ? "w-auto min-w-11 px-2 text-sm font-semibold tabular-nums" : ""],
  square: props.kind !== "rate",
  disabled: props.disabled,
  "aria-label": props.kind === "rate" ? `${props.label}: ${player.rate.value}×` : props.label,
  title: props.label,
  "data-action": props.kind,
  onWheel: wheel,
}))
const options = computed(() => (props.kind === "rate" ? RATES.map((rate) => ({ value: String(rate), label: `${rate}×` })) : (["off", "all", "one"] as const).map((mode) => ({ value: mode, label: { off: props.text.repeatOff, all: props.text.repeatAll, one: props.text.repeatOne }[mode] }))))
const pick = (value: string | undefined) => value && (props.kind === "rate" ? player.setRate(Number(value)) : player.setRepeat(value as "off"))
</script>

<template>
  <LpSegmented v-if="look === 'row'" size="sm" :options="options" :model-value="kind === 'rate' ? String(player.rate.value) : player.repeat.value" :aria-label="label" v-bind="$attrs" @update:model-value="pick" @wheel="wheel" />
  <LpButton v-else-if="look === 'button'" v-bind="{ ...button, ...$attrs }" @click="step(1, true)">
    <slot><SteadyText :text="`${player.rate.value}×`" widest="1.25×" /></slot>
  </LpButton>
  <LpPopover v-else-if="slots.panel" v-model:open="open" side="top" :aria-label="label" panel-class="w-auto min-w-0">
    <template #trigger>
      <LpButton v-bind="{ ...button, ...$attrs }"><slot><SteadyText :text="`${player.rate.value}×`" widest="1.25×" /></slot></LpButton>
    </template>
    <slot name="panel" v-bind="inside" />
  </LpPopover>
  <LpDropdownMenu v-else :items="items" :title="label" side="top">
    <template #trigger>
      <LpButton v-bind="{ ...button, ...$attrs }"><slot><SteadyText :text="`${player.rate.value}×`" widest="1.25×" /></slot></LpButton>
    </template>
  </LpDropdownMenu>
</template>
