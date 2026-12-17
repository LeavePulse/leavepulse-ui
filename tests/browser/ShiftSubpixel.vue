<script setup lang="ts">
import { useShift } from "../../src"

const shift = useShift({ axis: "height" })
;(window as unknown as { shiftRetune: () => void }).shiftRetune = shift.retune
</script>

<template>
  <div class="w-96 p-4">
    <div :ref="(node) => { shift.el.value = node as HTMLElement | null }" data-testid="box" class="overflow-hidden">
      <div v-for="n in 3" :key="n" style="height: 20.3px">Row {{ n }}</div>
    </div>
  </div>
</template>
