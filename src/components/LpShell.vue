<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * An application frame of the app's own, from parts: the same grid of named
 * areas LpAppShell stands on (shellLayout.ts), with the app deciding what
 * goes in each.
 *
 *   <LpShell layout="header-first">
 *     <LpShellHeader>…brand, search, account…</LpShellHeader>
 *     <LpShellSidebar><LpSidebar :items="nav" responsive /></LpShellSidebar>
 *     <LpShellMain>…the page…</LpShellMain>
 *     <LpShellAside>…details…</LpShellAside>
 *   </LpShell>
 *
 * - `layout` (sidebar, header-first, topbar), `side` and `inset` arrange the
 *   areas; the order of the parts in the markup does not matter, and a part
 *   left out takes no room.
 * - `scroll="document"` (default): the window scrolls the page, the header,
 *   sidebar, aside and bottom bar stay in view (sticky), and everything a
 *   browser does with a long page keeps working. `"region"`: the frame is the
 *   viewport and LpShellMain scrolls.
 * - Sets `--lp-shell-header` (the header's height) for anything of the
 *   page's that has to stay clear of it.
 *
 * LpAppShell is the ready-made frame on the same map: a rail with the kit's
 * navigation, a header with a title and actions, drawers and bottom bars on
 * a phone. These parts are for a frame it does not cover.
 */
import { computed, provide, ref } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { SHELL_CONTEXT } from "./shellContext"
import { SHELL_ROWS, shellGrid, type ShellLayout, type ShellSide } from "./shellLayout"

const props = withDefaults(
  defineProps<{
    layout?: ShellLayout
    side?: ShellSide
    inset?: boolean
    scroll?: "document" | "region"
  }>(),
  { layout: "sidebar", side: "left", inset: false, scroll: "document" },
)

const headerHeight = ref(0)
const windowScrolls = computed(() => props.scroll !== "region")
provide(SHELL_CONTEXT, {
  layout: computed(() => props.layout),
  side: computed(() => props.side),
  inset: computed(() => props.inset && props.layout !== "topbar"),
  windowScrolls,
  headerHeight,
})

const grid = computed(() => shellGrid(props.layout, props.side))
const style = computed(() => ({
  gridTemplateAreas: grid.value.areas,
  gridTemplateColumns: grid.value.columns,
  gridTemplateRows: SHELL_ROWS,
  "--lp-shell-header": `${headerHeight.value}px`,
}))

const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  windowScrolls.value ? "grid min-h-dvh overflow-x-clip bg-surface text-ink" : "grid h-dvh overflow-hidden bg-surface text-ink",
)
</script>

<template>
  <div v-bind="rest" :class="rootClass" :style="style" :data-layout="layout" :data-side="side" data-lp-shell>
    <slot />
  </div>
</template>
