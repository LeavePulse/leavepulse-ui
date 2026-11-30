<script lang="ts">
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/* A column beside the page, in an LpShell: details, a preview, help. In view under the header while the window scrolls. See LpShell. */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useShellContext } from "./shellContext"

const shell = useShellContext("LpShellAside")
const own = computed(() =>
  [
    "flex min-h-0 w-80 flex-col overflow-y-auto border-l border-line bg-surface",
    shell.windowScrolls.value ? "sticky top-(--lp-shell-header) h-[calc(100dvh-var(--lp-shell-header))] self-start" : "",
  ].join(" "),
)
const { class: cls, attrs } = useMergedAttrs(own)
</script>

<template>
  <aside v-bind="attrs" :class="cls" style="grid-area: aside" data-lp-shell-aside>
    <slot />
  </aside>
</template>
