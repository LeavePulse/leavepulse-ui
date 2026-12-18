<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The sidebar card's parts, for its `ui` prop, `lpConfig({ ui: { sidebarCard } })` and `[data-part]` CSS. */
export type SidebarCardPart = "root" | "leading" | "icon" | "body" | "title" | "sub" | "trailing" | "link"
</script>

<script setup lang="ts">
/*
 * A compact block in the sidebar for what the whole app is about right now:
 * a connection and its server, the plan and its limit, the project being
 * edited. An icon (with a status light on its corner), a title, a line under
 * it and one control at the end (a switch, a button).
 *
 *   <LpSidebar>
 *     <template #top>
 *       <LpSidebarCard icon="lucide:shield-check" title="Connected" sub="Frankfurt · 24 ms" status="online">
 *         <template #trailing><LpSwitch v-model="on" aria-label="Connection" /></template>
 *       </LpSidebarCard>
 *     </template>
 *   </LpSidebar>
 *
 * Meant for LpSidebar's #top slot, between the header and the nav, where it
 * learns whether the rail is folded to icons: then it is the icon and its
 * light alone, centred where the rows' icons are, and the rest is a tooltip.
 * The fold is the rail's own width easing: the card clips to the icon while
 * the words fade, nothing is swapped. With `to` / `href` the card is a link,
 * with a `select` listener (or `interactive`) a button; the trailing control
 * sits above that surface.
 */
import { computed, getCurrentInstance } from "vue"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpIcon from "./LpIcon.vue"
import LpStatus from "./LpStatus.vue"
import LpTooltip from "./LpTooltip.vue"
import PressSurface from "./PressSurface.vue"
import { resolveLink, type LinkTarget } from "./link"
import type { MeterTone } from "./meter"
import { useSidebarScope } from "./sidebar"
import { STATUS_LABELS, type StatusKind } from "./status"
import { TONES, toneOf, type ToneName } from "./tone"

const props = withDefaults(
  defineProps<{
    title: string
    /** The line under the title: a server and its ping, a plan's renewal date. */
    sub?: string
    icon?: string
    /** The icon tile's tone. */
    iconTone?: ToneName
    /** A status light on the icon's corner (LpStatus's states); its word is spoken and in the compact tooltip. */
    status?: StatusKind
    /** The status's word, when the state's own name is not the right one ("Protected"). */
    statusLabel?: string
    /** Overrides the status's tone. */
    statusTone?: MeterTone
    to?: LinkTarget
    href?: string
    /** The link opens in a new tab. */
    external?: boolean
    /** A button without a `select` listener of its own (one bound through `v-on`). */
    interactive?: boolean
    /** Icon only, the rest in a tooltip. Unset, it follows the sidebar it is in. */
    compact?: boolean
    /** Classes for the parts: root, leading (the icon's box), icon (the tile), body, title, sub, trailing (the control's box), link (the press surface). */
    ui?: UiOverrides<SidebarCardPart>
  }>(),
  { iconTone: "brand", external: false, interactive: false, compact: undefined },
)

const emit = defineEmits<{
  /** The card was pressed and has no link. */
  (e: "select"): void
}>()

defineSlots<{
  /** In place of the icon tile: an avatar, a flag. */
  leading?: () => unknown
  /** In place of the `sub` text: a meter, a line with a badge. */
  sub?: () => unknown
  /** One control at the end, above the card's own surface: a switch, a button. Hidden in the icon rail. */
  trailing?: () => unknown
}>()

const scope = useSidebarScope(() => props.compact)
const compact = computed(() => scope.compact())

const linkComponent = useLinkComponent()
const link = computed(() => resolveLink(linkComponent.value, { to: props.to, href: props.href }))
const instance = getCurrentInstance()
const pressable = computed(() => !link.value && (props.interactive || !!instance?.vnode.props?.onSelect))
const surface = computed(() => !!link.value || pressable.value)

const ui = useUi<SidebarCardPart>(
  "sidebarCard",
  () => ({
    root: [
      "relative flex w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-card border py-1.5 pe-1.5 outline-none",
      "transition-[background-color,border-color,padding] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
      scope.start(),
      compact.value ? "border-transparent bg-transparent" : "border-line bg-surface-soft/60",
      surface.value && !compact.value ? "hover:bg-surface-soft" : "",
      !surface.value && compact.value ? "focus-visible:ring-2 focus-visible:ring-ring" : "",
    ].join(" "),
    leading: "relative shrink-0",
    icon: `grid size-9 place-items-center rounded-tile ${TONES[toneOf(props.iconTone)].chip}`,
    body: `min-w-0 flex-1 transition-opacity duration-(--duration-fast) motion-reduce:transition-none ${compact.value ? "opacity-0" : ""}`,
    title: "truncate text-sm font-medium text-ink",
    sub: "truncate text-xs text-muted",
    trailing: `relative z-[2] flex shrink-0 items-center transition-opacity duration-(--duration-fast) motion-reduce:transition-none ${compact.value ? "pointer-events-none opacity-0" : ""}`,
    link: "absolute inset-0 z-[1] rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const names = useLabels<Record<StatusKind, string>>("status", STATUS_LABELS)
const statusWord = computed(() => (props.status ? (props.statusLabel ?? names.value[props.status]) : ""))

// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment): folded, the card's text is a tooltip on
// whatever takes the focus, the press surface, or the card itself (a Tab stop
// only then).

/* The light sits on the tile's corner, ringed in the rail's colour so it reads apart from the tile. */
const lightUi = { root: "absolute -bottom-0.5 -right-0.5 z-[1]", light: "size-2.5 rounded-full ring-2 ring-surface-raised" }
</script>

<template>
  <LpTooltip :disabled="!compact || surface" side="right">
  <div
    v-bind="rest"
    :class="rootClass"
    :tabindex="compact && !surface ? 0 : undefined"
    :data-compact="compact || undefined"
    data-lp-sidebar-card
    data-part="root"
  >
    <LpTooltip v-if="surface" :disabled="!compact" side="right">
      <PressSurface
        :link="link"
        :pressable="pressable"
        :label="title"
        :external="external"
        :class="ui.link"
        @select="emit('select')"
      />
      <template #content>
        <span class="block font-medium">{{ title }}</span>
        <span v-if="sub" class="block text-muted">{{ sub }}</span>
        <span v-if="status" class="block text-muted">{{ statusWord }}</span>
      </template>
    </LpTooltip>
    <div :class="ui.leading" data-part="leading">
      <slot name="leading">
        <span :class="ui.icon" data-part="icon" aria-hidden="true">
          <LpIcon v-if="icon" :name="icon" :size="18" />
          <span v-else class="text-sm font-semibold">{{ [...title][0] }}</span>
        </span>
      </slot>
      <LpStatus
        v-if="status"
        :state="status"
        :label="statusLabel"
        :tone="statusTone"
        hide-label
        size="sm"
        :menu="false"
        :ui="lightUi"
      />
    </div>
    <div :class="ui.body" data-part="body">
      <div :class="ui.title" data-part="title">{{ title }}</div>
      <div v-if="sub || $slots.sub" :class="ui.sub" data-part="sub"><slot name="sub">{{ sub }}</slot></div>
    </div>
    <div v-if="$slots.trailing" :class="ui.trailing" :inert="compact || undefined" data-part="trailing">
      <slot name="trailing" />
    </div>
  </div>
    <template #content>
      <span class="block font-medium">{{ title }}</span>
      <span v-if="sub" class="block text-muted">{{ sub }}</span>
      <span v-if="status" class="block text-muted">{{ statusWord }}</span>
    </template>
  </LpTooltip>
</template>
