<script setup lang="ts">
/*
 * The page menu's lazy half (see usePageMenu): mounted on the first
 * right-click that nothing else took. It builds the items for what was hit
 * and hands its hidden anchor back, so each right-click opens it at the
 * pointer.
 */
import { computed } from "vue"
import { useFieldMenu } from "../composables/useFieldMenu"
import { useLabels } from "../composables/useLpConfig"
import { navCan, pageMenuExtras, PAGE_MENU_LABELS, type PageMenuContext, type PageMenuItems, type PageMenuLabels } from "../composables/pageMenu"
import { joinMenus } from "./menuText"
import LpContextMenu from "./LpContextMenu.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = defineProps<{
  context: PageMenuContext | null
  items?: PageMenuItems
  link?: () => string
  labels?: Partial<PageMenuLabels>
}>()
const emit = defineEmits<{ ready: [anchor: Element] }>()

const text = useLabels<PageMenuLabels>("pageMenu", PAGE_MENU_LABELS, () => props.labels)
const field = useFieldMenu(() => props.context?.field ?? null)
const b = field.menu

function view(): Window | null {
  return props.context?.target?.ownerDocument.defaultView ?? (typeof window === "undefined" ? null : window)
}

function pageItems(win: Window): ContextMenuItemDef[] {
  return [
    { label: text.value.back, icon: "lucide:arrow-left", shortcut: "Alt+ArrowLeft", disabled: !navCan(win, "back"), onSelect: () => win.history.back() },
    { label: text.value.forward, icon: "lucide:arrow-right", shortcut: "Alt+ArrowRight", disabled: !navCan(win, "forward"), onSelect: () => win.history.forward() },
    { label: text.value.reload, icon: "lucide:rotate-cw", shortcut: "F5", onSelect: () => win.location.reload() },
    { ...b.copyItem(() => props.link?.() ?? win.location.href, text.value.copyPageLink), icon: "lucide:link", separatorBefore: true },
  ]
}

function imageItems(image: HTMLImageElement): ContextMenuItemDef[] {
  const src = image.currentSrc || image.src
  return [
    { label: text.value.openImage, icon: "lucide:external-link", onSelect: () => view()?.open(src, "_blank", "noopener,noreferrer") },
    b.copyImageItem(() => fetch(src).then((response) => response.blob())),
    b.copyItem(src, text.value.copyImageAddress),
    { ...b.downloadItem(src), label: text.value.saveImage },
  ]
}

const menu = computed<ContextMenuItemDef[]>(() => {
  const hit = props.context
  const win = view()
  if (!hit || !win) return []
  const extras = pageMenuExtras(props.items, hit)
  if (hit.field) return joinMenus(field.items.value, extras)
  const own: ContextMenuItemDef[][] = []
  if (hit.selection) own.push([{ ...b.copyItem(hit.selection), shortcut: "Ctrl+C" }])
  if (hit.link) own.push(b.anchorItems(hit.link.el))
  if (hit.image) own.push(imageItems(hit.image))
  if (!own.length) own.push(pageItems(win))
  return joinMenus(...own, extras)
})

let told = false
function setAnchor(el: unknown) {
  if (told || !(el instanceof Object) || !("isConnected" in el)) return
  told = true
  emit("ready", el as Element)
}
</script>

<template>
  <LpContextMenu :items="menu" always no-hint>
    <span :ref="setAnchor" hidden data-lp-page-menu />
  </LpContextMenu>
</template>
