<script lang="ts">
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * The frame's side column, in an LpShell: the full height of the window beside
 * the header, or the height under it in `header-first`, in view while the
 * window scrolls. Put LpSidebar in it, or anything of the app's. See LpShell.
 */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useShellContext } from "./shellContext"
import { railSticky } from "./shellLayout"

const shell = useShellContext("LpShellSidebar")
// The topbar layout has no sidebar area: placed anyway it opened an implicit column, so it hides there.
const { class: cls, attrs } = useMergedAttrs(computed(() => `${railSticky(shell.layout.value, shell.windowScrolls.value)} shrink-0${shell.layout.value === "topbar" ? " hidden" : ""}`))
</script>

<template>
  <div v-bind="attrs" :class="cls" style="grid-area: sidebar" data-lp-shell-sidebar>
    <slot />
  </div>
</template>
