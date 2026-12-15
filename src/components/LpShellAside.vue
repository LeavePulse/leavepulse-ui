<script lang="ts">
export default { inheritAttrs: false }

/** The shell aside's parts, for its `ui` prop, `lpConfig({ ui: { shellAside } })` and `[data-part]` CSS. */
export type ShellAsidePart = "root"
</script>

<script setup lang="ts">
/* A column beside the page, in an LpShell: details, a preview, help. In view under the header while the window scrolls. See LpShell. */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useShellContext } from "./shellContext"
import PanelScrollbar from "./PanelScrollbar.vue"

const shell = useShellContext("LpShellAside")
const own = computed(() =>
  [
    "flex min-h-0 w-80 flex-col overflow-y-auto border-l border-line bg-surface",
    shell.windowScrolls.value ? "sticky top-(--lp-shell-header) h-[calc(100dvh-var(--lp-shell-header))] self-start" : "",
  ].join(" "),
)
const props = defineProps<{
  /** Classes for the parts: root (the shell aside itself). */
  ui?: UiOverrides<ShellAsidePart>
}>()
const ui = useUi<ShellAsidePart>("shellAside", () => ({ root: own.value }), () => props.ui)
const { class: cls, attrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <aside data-part="root" v-bind="attrs" :class="cls" style="grid-area: aside" data-lp-shell-aside>
    <PanelScrollbar />
    <slot />
  </aside>
</template>
