<script setup lang="ts">
import { LpLiquidGlass } from "../../src"

const bg = `data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400'><defs><pattern id='p' width='40' height='40' patternUnits='userSpaceOnUse'><rect width='40' height='40' fill='#1d4ed8'/><rect width='20' height='20' fill='#f59e0b'/><rect x='20' y='20' width='20' height='20' fill='#10b981'/></pattern></defs><rect width='600' height='400' fill='url(#p)'/><text x='40' y='220' font-size='64' font-family='sans-serif' fill='white'>Liquid glass</text></svg>")}`
const stageStyle = { backgroundImage: `url("${bg}")` }
</script>

<template>
  <div class="relative h-[400px] w-[600px] bg-cover" :style="stageStyle" data-testid="stage">
    <LpLiquidGlass class="absolute left-[120px] top-[150px] grid h-[120px] w-[320px] place-items-center rounded-full text-lg font-semibold text-white" data-testid="pane">
      Now playing
    </LpLiquidGlass>
  </div>
</template>
