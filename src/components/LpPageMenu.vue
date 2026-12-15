<script setup lang="ts">
/* lp-ui: none — a page-wide listener; the menu it opens is LpContextMenu, styled through its own ui */
/*
 * The app's right-click menu for the page itself, and the switch for the
 * browser's own one (see `NativeMenuPolicy`). LpAppShell mounts one from its
 * `nativeMenu`; an app without the shell mounts it once near its root.
 *
 *   <LpPageMenu policy="off" :items="(hit) => [{ label: 'Command palette', shortcut: 'Ctrl+K', onSelect: openPalette }]" />
 *
 * Where nothing else has a menu, a right-click gets: in a text field the kit's
 * field menu (Cut, Copy, Paste, Select all); on a link Open, Open in new tab,
 * Copy link; on a picture Open, Copy image, Copy address, Save; on selected
 * text Copy; on a bare spot Back, Forward, Reload, Copy page link. The app's
 * `items` come last, on every one of them. "allow" (the default) installs
 * nothing at all.
 */
import { computed, defineAsyncComponent } from "vue"
import { useLpConfig } from "../composables/useLpConfig"
import { usePageMenu, type PageMenuItems, type PageMenuLabels } from "../composables/pageMenu"
import type { NativeMenuPolicy } from "../composables/menuRoot"
import { useView, viewWindow } from "../composables/useView"

const props = defineProps<{
  /** How far the browser's own menu gets through. Unset: `lpConfig({ nativeMenu })`, else "allow". */
  policy?: NativeMenuPolicy
  /** The app's items, after the built-in ones: a list, or a function of what was hit. */
  items?: PageMenuItems
  /** The link Copy page link copies (a public address for an app shown through a proxy). Default: the address bar's. */
  link?: () => string
  /** Text over scope "pageMenu". */
  labels?: Partial<PageMenuLabels>
}>()

const PageMenu = defineAsyncComponent(() => import("./PageMenu.vue"))

const config = useLpConfig()
const view = useView()
const policy = computed<NativeMenuPolicy>(() => props.policy ?? config.value.nativeMenu ?? "allow")
const menu = usePageMenu({ policy, view: () => (typeof window === "undefined" ? null : viewWindow(view.value)) })
</script>

<template>
  <PageMenu
    v-if="menu.wanted.value && policy !== 'allow'"
    :context="menu.context.value"
    :items="items"
    :link="link"
    :labels="labels"
    @ready="menu.onReady"
  />
</template>
