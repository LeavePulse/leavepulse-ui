<script lang="ts">
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/* The frame's top bar, in an LpShell: in view while the window scrolls, the top of the card when `inset`. See LpShell. */
import { computed, ref } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useShellContext } from "./shellContext"
import { insetClasses } from "./shellLayout"

const shell = useShellContext("LpShellHeader")
const el = ref<HTMLElement | null>(null)
useResizeObserver(el, (_, target) => (shell.headerHeight.value = (target as HTMLElement).offsetHeight), { immediate: true })

const own = computed(() =>
  [
    "relative z-(--z-sticky) flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:px-6",
    shell.windowScrolls.value ? "sticky top-0" : "",
    shell.inset.value ? insetClasses(shell.side.value, shell.layout.value).header : "",
  ].join(" "),
)
const { class: cls, attrs } = useMergedAttrs(own)
</script>

<template>
  <header ref="el" v-bind="attrs" :class="cls" style="grid-area: header" data-lp-shell-header>
    <slot />
  </header>
</template>
