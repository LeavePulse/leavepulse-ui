<script lang="ts">
export default { inheritAttrs: false }

/** The shell main's parts, for its `ui` prop, `lpConfig({ ui: { shellMain } })` and `[data-part]` CSS. */
export type ShellMainPart = "root"
</script>

<script setup lang="ts">
/* The page, in an LpShell: the scrolling region in `scroll="region"`, the body of the card when `inset`. See LpShell. */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useShellContext } from "./shellContext"
import { insetClasses } from "./shellLayout"

const shell = useShellContext("LpShellMain")
const own = computed(() =>
  [
    "flex min-h-0 min-w-0 flex-col outline-none",
    shell.windowScrolls.value ? "" : "overflow-y-auto overscroll-contain",
    shell.inset.value ? insetClasses(shell.side.value, shell.layout.value).main : "",
  ].join(" "),
)
const props = defineProps<{
  /** Classes for the parts: root (the shell main itself). */
  ui?: UiOverrides<ShellMainPart>
}>()
const ui = useUi<ShellMainPart>("shellMain", () => ({ root: own.value }), () => props.ui)
const { class: cls, attrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <main data-part="root" v-bind="attrs" :class="cls" tabindex="-1" style="grid-area: main" data-lp-shell-main>
    <slot />
  </main>
</template>
