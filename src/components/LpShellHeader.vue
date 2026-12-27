<script lang="ts">
export default { inheritAttrs: false }

/** The shell header's parts, for its `ui` prop, `lpConfig({ ui: { shellHeader } })` and `[data-part]` CSS. */
export type ShellHeaderPart = "root"
</script>

<script setup lang="ts">
/* The frame's top bar, in an LpShell: in view while the window scrolls, the top of the card when `inset`. See LpShell. */
import { computed, ref } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useShellContext } from "./shellContext"
import { insetClasses } from "./shellLayout"

const shell = useShellContext("LpShellHeader")
const el = ref<HTMLElement | null>(null)
useResizeObserver(el, (_, target) => (shell.headerHeight.value = (target as HTMLElement).offsetHeight), { immediate: true })

const own = computed(() =>
  [
    "relative z-(--z-sticky) flex h-(--lp-header-height,4rem) shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:px-6",
    shell.windowScrolls.value ? "sticky top-0" : "",
    shell.inset.value ? insetClasses(shell.side.value, shell.layout.value).header : "",
  ].join(" "),
)
const props = defineProps<{
  /** Classes for the parts: root (the shell header itself). */
  ui?: UiOverrides<ShellHeaderPart>
}>()
const ui = useUi<ShellHeaderPart>("shellHeader", () => ({ root: own.value }), () => props.ui)
const { class: cls, attrs } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <header ref="el" data-part="root" v-bind="attrs" :class="cls" style="grid-area: header" data-lp-shell-header>
    <slot />
  </header>
</template>
