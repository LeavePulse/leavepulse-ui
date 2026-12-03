<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The alert's parts, for its `ui` prop, `lpConfig({ ui: { alert } })` and `[data-part]` CSS. */
export type AlertPart = "root" | "icon" | "title" | "body" | "actions"
</script>

<script setup lang="ts">
import { tv, type VariantProps } from "tailwind-variants"
import { computed, ref, useSlots, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import IconCloseButton from "./IconCloseButton.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import { joinMenus, MENU_LABELS, textOfParts, type MenuLabels } from "./menuItems"
import LpSwap from "./LpSwap.vue"
import { slotText } from "./slotText"
import { TONES, toneLook } from "./tone"

const alert = tv({
  /*
   * An alert changes while it is read (saving → saved → failed), so the change
   * shows as one: the tint eases between variants, the icon turns over, and
   * the message is swapped by LpSwap, its box easing to the new height.
   */
  base: "flex flex-wrap gap-3 rounded-card border p-4 text-sm transition-[background-color,border-color,color] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
  variants: {
    // The tint is the tone's quiet panel (tone.ts); an info alert is a plain
    // neutral panel whose meaning is carried by its brand-coloured icon alone.
    variant: {
      info: `${TONES.neutral.panel} text-ink`,
      success: `${TONES.success.panel} text-ink`,
      warning: `${TONES.warning.panel} text-ink`,
      danger: `${TONES.danger.panel} text-ink`,
    },
  },
  defaultVariants: { variant: "info" },
})

type AlertVariants = VariantProps<typeof alert>

const ICONS: Record<NonNullable<AlertVariants["variant"]>, string> = {
  info: "lucide:info",
  success: "lucide:circle-check",
  warning: "lucide:triangle-alert",
  danger: "lucide:octagon-alert",
}

const props = withDefaults(
  defineProps<{
    variant?: AlertVariants["variant"]
    title?: string
    icon?: string
    /**
     * Announce the alert to screen readers when it appears. "assertive"
     * (role=alert) interrupts and is for something that needs action now,
     * "polite" (role=status) waits its turn, false reads it in place. By
     * default only `danger` interrupts: an info or success banner that is part
     * of the page from the start should not be shouted on load.
     */
    live?: "assertive" | "polite" | false
    /**
     * Work is under way: the icon becomes LpLoader's spinner (unless `icon` is
     * given, which then spins instead) and the alert is announced politely.
     * A loader drawn as a still icon read as a frozen page.
     */
    busy?: boolean
    /** Classes for the parts: root, icon, title, body, actions. */
    ui?: UiOverrides<AlertPart>
    /** A close button at the end (and Dismiss in the menu), which emits `dismiss`: the app removes the alert. */
    dismissible?: boolean
    /**
     * The right-click menu (also Shift+F10 / the menu key inside it): Copy
     * message, and Dismiss when `dismissible`. False leaves the browser's own
     * menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the alert's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { variant: "info", live: undefined, busy: false, dismissible: false, menu: true },
)

const emit = defineEmits<{ (e: "dismiss"): void }>()
const words = useLabels<MenuLabels>("menu", MENU_LABELS)

/* Loaded on the first right-click. The message is read off the alert as it stands, whatever the slots drew. */
const alertMenu = useMenuHost(
  (event) => event.currentTarget as HTMLElement,
  (items, root) => {
    return joinMenus(
      [
        items.copyItem(() => textOfParts(root, ["title", "body"]), items.labels.value.copyMessage),
        ...(props.dismissible ? [{ label: items.labels.value.dismiss, icon: "lucide:x", onSelect: () => emit("dismiss") }] : []),
      ],
      props.menuItems,
    )
  },
  { enabled: () => props.menu },
)

// A region that was busy stays a polite region after the work ends: dropping
// the role exactly when the result replaces "Saving…" would leave the result
// unannounced, and a live region that comes and goes is read unreliably.
const wasBusy = ref(props.busy)
watch(() => props.busy, (busy) => {
  if (busy) wasBusy.value = true
})

const role = computed(() => {
  const live = props.live ?? (props.variant === "danger" ? "assertive" : wasBusy.value ? "polite" : false)
  return live === "assertive" ? "alert" : live === "polite" ? "status" : undefined
})

// `p-3` or a different border must beat the variant's own, not race it.
const ui = useUi<AlertPart>(
  "alert",
  () => ({
    root: alert({ variant: props.variant }),
    icon: "relative mt-0.5 grid size-[18px] shrink-0 place-items-center",
    title: "font-semibold text-ink",
    body: "text-muted-strong",
    actions: "ms-auto flex max-w-full shrink-0 flex-wrap items-start justify-end gap-2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const spinning = computed(() => props.busy && !props.icon)
// An alert's own icon shows the work too, without losing its meaning: one
// that is a turn already (refresh, rotate, loader) turns; any other (a
// wifi-off, a cloud) would read as a spinning picture, so it breathes instead.
const TURNING = /(^|:)(refresh-c?c?w|rotate-c?c?w|loader(-circle|-pinwheel)?)$/
const busyMotion = computed(() =>
  !props.busy ? "" : TURNING.test(resolvedIcon.value) ? "animate-spin motion-reduce:animate-none" : "animate-pulse motion-reduce:animate-none",
)
const resolvedIcon = computed(() => props.icon ?? ICONS[props.variant ?? "info"])
const iconTone = computed(() => toneLook(props.variant ?? "info").text)

// What counts as another message: the variant, the title and the slot's words
// when it is plain text. Rich content keeps its key and only eases its height.
const slots = useSlots()
const messageKey = () => [props.variant, props.title ?? "", slotText(slots.default) ?? ""].join("\u0000")
</script>

<template>
  <div :class="rootClass" :role="role" :aria-busy="busy || undefined" :data-variant="variant" data-lp-alert data-part="root" v-bind="rest" @contextmenu="alertMenu.onContextMenu">
    <!-- The busy loader shows at once, since it replaces the icon, and stays
         silent: the alert's own role and aria-busy already announce the work. -->
    <span :class="ui.icon" data-part="icon" aria-hidden="true">
      <!-- #icon draws the alert's own mark in place of the kind's. -->
      <slot name="icon" :busy="busy">
      <Transition
        enter-from-class="scale-50 opacity-0"
        leave-to-class="scale-50 opacity-0"
        enter-active-class="transition-[scale,opacity] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
        leave-active-class="absolute transition-[scale,opacity] duration-(--duration-fast) ease-out motion-reduce:transition-none"
      >
        <LpLoader
          v-if="spinning"
          key="busy"
          size="inline"
          :delay="0"
          class="text-[18px] transition-colors duration-(--duration-medium)"
          :class="iconTone"
        />
        <LpIcon
          v-else
          :key="resolvedIcon"
          :name="resolvedIcon"
          :size="18"
          :class="[iconTone, 'transition-colors duration-(--duration-medium)', busyMotion]"
        />
      </Transition>
      </slot>
    </span>
    <!-- The message keeps room for a line of words; when the actions would
         squeeze it below that (a phone, two buttons), they wrap under it to
         the end edge instead of folding the text one letter per line. -->
    <LpSwap :swap-key="messageKey()" class="min-w-[min(100%_-_2.5rem,14rem)] flex-1 basis-0 [overflow-wrap:anywhere]">
      <p v-if="title || $slots.title" :class="ui.title" data-part="title"><slot name="title">{{ title }}</slot></p>
      <div :class="[ui.body, title || $slots.title ? 'mt-0.5' : '']" data-part="body">
        <slot />
      </div>
    </LpSwap>
    <!-- What to do about it, at the end of the line: retry, dismiss, open the log. -->
    <div v-if="$slots.actions || dismissible" :class="ui.actions" data-part="actions">
      <slot name="actions" />
      <IconCloseButton v-if="dismissible" :label="words.dismiss" @click="emit('dismiss')" />
    </div>
    <LazyMenu v-if="alertMenu.wanted.value" v-bind="alertMenu.props" />
  </div>
</template>
