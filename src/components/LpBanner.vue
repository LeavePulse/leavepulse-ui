<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpBanner. */
export type BannerLabels = { dismiss: string }

/** The banner's parts, for its `ui` prop, `lpConfig({ ui: { banner } })` and `[data-part]` CSS. */
export type BannerPart = "root" | "icon" | "title" | "body" | "controls" | "close"
</script>

<script setup lang="ts">
/*
 * A strip across the top of the app for something everyone on it should
 * know: maintenance tonight, a new version ready, a payment that failed.
 * LpAlert is for a message inside a page; a toast goes away by itself.
 * Its place is LpAppShell's `#banner` slot: across the whole content region
 * under the header, outside the page's scroll. Inside a page column it reads
 * as a square-cornered alert; use LpAlert there.
 *
 *   <LpBanner id="maint-2026-12-01" tone="warning" title="Maintenance tonight 02:00–03:00" dismissible>
 *     <template #actions><LpButton size="xs" variant="soft">Details</LpButton></template>
 *   </LpBanner>
 *
 * - `dismissible` with an `id` remembers the dismissal (the kit's storage), so
 *   the same banner stays gone; a new id shows again. Without an id it only
 *   hides until reload. `v-model:open` drives it from the app instead.
 * - A status region, so a banner that appears while the page is open is read.
 * - Tones as everywhere: brand (default), success, warning, danger, neutral.
 * - It folds open when it appears (also when it mounts already open, as a
 *   banner behind the app's own `v-if` does) and folds shut when dismissed,
 *   so the page under it slides instead of jumping; a dismissible one also dismisses from
 *   its right-click menu.
 */
import { computed, ref } from "vue"
import { focusAfter } from "../composables/useFocusKeeper"
import { durationToken } from "../composables/easing"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { usePersisted } from "../composables/usePersisted"
import { useUi, type UiOverrides } from "../composables/useUi"
import IconCloseButton from "./IconCloseButton.vue"
import LpAlert from "./LpAlert.vue"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, textOfParts, useMenuItems } from "./menuItems"
import { toneLook, toneOf } from "./tone"

const props = withDefaults(
  defineProps<{
    /** Remembers a dismissal under this id. */
    id?: string
    title?: string
    description?: string
    tone?: string
    icon?: string
    dismissible?: boolean
    labels?: Partial<BannerLabels>
    /**
     * Classes for the banner's parts: root (the strip), icon, title, body (the
     * message), controls (the row of the actions slot and the close button),
     * close (the dismiss button, added to its own classes).
     */
    ui?: UiOverrides<BannerPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key inside it), headed
     * by the title: Copy text, and Dismiss when `dismissible`. False leaves
     * the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the banner's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { tone: "brand", dismissible: false, menu: true },
)
const open = defineModel<boolean>("open", { default: true })
const emit = defineEmits<{ (e: "dismiss"): void }>()
const labels = useLabels<BannerLabels>("banner", { dismiss: "Dismiss" }, () => props.labels)

const shared = useMenuItems()
const menu = computed<ContextMenuItemDef[]>(() =>
  props.menu
    ? joinMenus(
        [
          shared.copyItem(() => textOfParts(alertRef.value?.$el, ["title", "body"]), shared.labels.value.copyText),
          ...(props.dismissible ? [{ label: labels.value.dismiss, icon: "lucide:x", onSelect: dismiss }] : []),
        ],
        props.menuItems,
      )
    : [],
)

const dismissed = usePersisted<boolean>(() => (props.id ? `lp-banner:${props.id}` : false), false)
const shown = computed(() => open.value && !dismissed.value)

/* An LpAlert drawn as a strip: its icons, live region and message swap; the banner's own tint for brand and neutral. */
const variant = computed(() => {
  const t = toneOf(props.tone, "brand")
  return t === "success" || t === "warning" || t === "danger" ? t : "info"
})
const look = computed(() => toneLook(props.tone, "brand"))

const alertRef = ref<{ $el: HTMLElement } | null>(null)
function dismiss() {
  // The banner folds away: focus inside it goes on to what follows it, not to <body>.
  const el = alertRef.value?.$el
  const onward = () => {
    const active = el?.ownerDocument.activeElement
    if (el && (!active || active === el.ownerDocument.body || el.contains(active))) focusAfter(el)?.focus()
  }
  onward()
  // From its right-click menu, the menu hands focus back into the banner as it closes (after its own
  // animation): while the banner folds away, focus arriving in it goes on too.
  if (el) {
    const doc = el.ownerDocument
    const redirect = (event: FocusEvent) => el.contains(event.target as Node) && onward()
    doc.addEventListener("focusin", redirect)
    setTimeout(() => {
      doc.removeEventListener("focusin", redirect)
      onward()
    }, durationToken("duration-slow", 320, el) + 100)
  }
  if (props.id) dismissed.value = true
  open.value = false
  emit("dismiss")
}

const ui = useUi<BannerPart>(
  "banner",
  () => ({
    root: `w-full items-center rounded-none border-x-0 border-t-0 px-4 py-2 ${look.value.panel}`,
    icon: `mt-0 ${look.value.text}`,
    title: "mr-2 inline font-medium",
    body: "inline",
    controls: "flex items-center gap-2",
    close: "",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <LpCollapse :open="shown" fade appear>
    <LpContextMenu :items="menu" :title="title">
      <!-- The banner's own menu holds the alert's Copy and Dismiss, so the alert keeps none of its own. -->
      <LpAlert
        ref="alertRef"
        :menu="false"
        v-bind="rest"
        :class="rootClass"
        :variant="variant"
        :title="title"
        :icon="icon"
        live="polite"
        :ui="{ icon: ui.icon, title: ui.title, body: ui.body }"
        data-lp-banner
        :data-tone="tone"
      >
        <slot>{{ description }}</slot>
        <template v-if="$slots.actions || dismissible" #actions>
          <div :class="ui.controls" data-part="controls">
            <slot name="actions" />
            <IconCloseButton v-if="dismissible" :label="labels.dismiss" :class="ui.close || undefined" data-part="close" @click="dismiss" />
          </div>
        </template>
      </LpAlert>
    </LpContextMenu>
  </LpCollapse>
</template>
