<script lang="ts">
export default { inheritAttrs: false }

/** The shell bottom bar's parts, for its `ui` prop, `lpConfig({ ui: { shellBottom } })` and `[data-part]` CSS. */
export type ShellBottomPart = "root"
</script>

<script setup lang="ts">
/* A bar at the frame's foot, in an LpShell: a phone's tab bar, a status line. In view while the window scrolls. See LpShell. */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useShellContext } from "./shellContext"

const shell = useShellContext("LpShellBottom")
const own = computed(() =>
  ["z-(--z-sticky) border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]", shell.windowScrolls.value ? "sticky bottom-0" : ""].join(" "),
)
const props = defineProps<{
  /** Classes for the parts: root (the shell bottom bar itself). */
  ui?: UiOverrides<ShellBottomPart>
}>()
const ui = useUi<ShellBottomPart>("shellBottom", () => ({ root: own.value }), () => props.ui)
const { class: cls, attrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div data-part="root" v-bind="attrs" :class="cls" style="grid-area: bottom" data-lp-shell-bottom>
    <slot />
  </div>
</template>
