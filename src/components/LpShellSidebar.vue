<script lang="ts">
export default { inheritAttrs: false }

/** The shell sidebar's parts, for its `ui` prop, `lpConfig({ ui: { shellSidebar } })` and `[data-part]` CSS. */
export type ShellSidebarPart = "root"
</script>

<script setup lang="ts">
/*
 * The frame's side column, in an LpShell: the full height of the window beside
 * the header, or the height under it in `header-first`, in view while the
 * window scrolls. Put LpSidebar in it, or anything of the app's. See LpShell.
 */
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useShellContext } from "./shellContext"
import { railSticky } from "./shellLayout"

const shell = useShellContext("LpShellSidebar")
// The topbar layout has no sidebar area: placed anyway it opened an implicit column, so it hides there.
const props = defineProps<{
  /** Classes for the parts: root (the side column itself). */
  ui?: UiOverrides<ShellSidebarPart>
}>()
const ui = useUi<ShellSidebarPart>(
  "shellSidebar",
  () => ({ root: `${railSticky(shell.layout.value, shell.windowScrolls.value)} shrink-0${shell.layout.value === "topbar" ? " hidden" : ""}` }),
  () => props.ui,
)
const { class: cls, attrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div data-part="root" v-bind="attrs" :class="cls" style="grid-area: sidebar" data-lp-shell-sidebar>
    <slot />
  </div>
</template>
