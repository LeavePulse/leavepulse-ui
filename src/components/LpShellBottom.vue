<script lang="ts">
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/* A bar at the frame's foot, in an LpShell: a phone's tab bar, a status line. In view while the window scrolls. See LpShell. */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useShellContext } from "./shellContext"

const shell = useShellContext("LpShellBottom")
const own = computed(() =>
  ["z-(--z-sticky) border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]", shell.windowScrolls.value ? "sticky bottom-0" : ""].join(" "),
)
const { class: cls, attrs } = useMergedAttrs(own)
</script>

<template>
  <div v-bind="attrs" :class="cls" style="grid-area: bottom" data-lp-shell-bottom>
    <slot />
  </div>
</template>
