<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it unmerged.
export default { inheritAttrs: false }

/** The status's parts, for its `ui` prop, `lpConfig({ ui: { status } })` and `[data-part]` CSS. */
export type StatusPart = "root" | "light" | "halo" | "dot" | "label"
</script>

<script setup lang="ts">
/*
 * What state something is in, as a light and a word: a server online, a bot
 * starting, a region degraded.
 *
 * Not LpBadge with a dot. A badge is a label whose text is the point and whose
 * dot is decoration; here the STATE is the point and the caller passes a state,
 * not a colour and a word. The light, the word, the pulse and the spoken text
 * all follow from it, so every status in an app looks and sounds the same, and
 * a change of state (starting → online) reads as one thing changing: the light
 * crossfades, the word rolls, the pulse starts or stops.
 */
import { computed, ref, watch } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpBadge from "./LpBadge.vue"
import LpCollapse from "./LpCollapse.vue"
import LpRollingText from "./LpRollingText.vue"
import { TONE_COLOR, type MeterTone } from "./meter"
import { STATUS_LABELS, STATUS_LOOK, type StatusKind } from "./status"

const props = withDefaults(
  defineProps<{
    state: StatusKind
    /** The word shown, when the state's own name is not the right one ("Ready", "In a match"). */
    label?: string
    /** Overrides the state's tone, for an app whose "offline" is an alarm rather than a rest state. */
    tone?: MeterTone
    /**
     * Overrides whether the light keeps pulsing. By default `starting` and
     * `down` do, and arriving at `online` gives three pulses, then rest;
     * `false` also drops those.
     */
    pulse?: boolean
    /**
     * `inline` (default) is a light and a word in running text or a table cell;
     * `pill` puts them on a chip, which is LpBadge's own: the chip is the
     * badge, the state (light, word, pulse, tone) is what this adds to it.
     */
    variant?: "inline" | "pill"
    size?: "sm" | "md"
    /**
     * Light only. The word is still there for screen readers and as a native
     * hint on hover, so a dense list can drop it visually without going silent.
     */
    hideLabel?: boolean
    /**
     * Speak changes as they happen (`role="status"`). Off by default: a table
     * of twenty servers announcing each flip would drown everything else.
     * Turn it on for the one status the user is waiting on.
     */
    announce?: boolean
    labels?: Partial<Record<StatusKind, string>>
    /** Classes for the parts: root (the line, or the chip under `pill`), light (the box of the light), halo (the pulse ring), dot (the light itself), label (the word). */
    ui?: UiOverrides<StatusPart>
    /**
     * Right-click menu: Copy (the word), then `menuItems`. Default on; false
     * leaves the browser's own. In a row or card with a menu of its own, the
     * status leaves the right-click to it unless `menuItems` are given.
     */
    menu?: boolean
    /** The app's actions, below Copy. Given, the status is also a Tab stop, so Shift+F10 reaches them. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { variant: "inline", size: "md", hideLabel: false, announce: false, pulse: undefined, menu: true },
)

const names = useLabels<Record<StatusKind, string>>("status", STATUS_LABELS, () => props.labels)

const look = computed(() => STATUS_LOOK[props.state] ?? STATUS_LOOK.unknown)
const tone = computed(() => props.tone ?? look.value.tone)
const pulsing = computed(() => props.pulse ?? look.value.pulse)

/*
 * Arriving at a state with `arrive` pulses (online) plays them once, then the
 * light rests: an endless pulse keeps a desktop window drawing every frame.
 * A fresh halo (by key) for each arrival restarts the count.
 */
const arrivals = ref(0)
const arriving = ref(false)
watch(
  () => props.state,
  (now, before) => {
    if (now === before || props.pulse === false) return
    arriving.value = !!STATUS_LOOK[now]?.arrive
    if (arriving.value) arrivals.value++
  },
)
const haloClass = computed(() => (pulsing.value ? "lp-status-halo--on" : arriving.value ? "lp-status-halo--arrive" : "opacity-0"))
const arriveCount = computed(() => look.value.arrive ?? 0)
const word = computed(() => props.label ?? names.value[props.state] ?? props.state)

const { host, tabindex, mark, ring } = useReadingMenu({
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  items: (b) => [b.copyItem(word.value)],
})

/*
 * Both variants are the one chip (LpBadge), `inline` with its fill and padding
 * taken off. A switch of `variant` or `size` is then a change of classes on
 * the same element rather than a different element: the fill fades in, the
 * padding, the text and the light grow on the kit's tokens, and nothing
 * remounts.
 */
const ui = useUi<StatusPart>(
  "status",
  () => ({
    root:
      props.variant === "pill"
        ? ""
        : ["bg-transparent px-0 py-0 text-muted-strong", props.size === "sm" ? "h-[1.2em]" : ""].join(" "),
    light: `relative inline-flex shrink-0 transition-[width,height] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none ${props.size === "sm" ? "size-1.5" : "size-2"}`,
    halo: "lp-status-halo absolute inset-0 rounded-full transition-[background-color,opacity] duration-(--duration-medium)",
    dot: "relative inline-flex size-full rounded-full transition-[background-color] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    label: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// The space between light and word: the chip's own, a little wider inline at `md`.
const wide = computed(() => props.variant === "inline" && props.size !== "sm")

/*
 * The chip's frame clips while it eases its width (a word rolling to a longer
 * one, the word folding away), and the light sits on its starting edge: the
 * pulse swelling past the light was cut along that edge and the top. The
 * frame reaches out by the halo's room on those sides and gives it back as
 * margin, so the layout does not move and the halo has space inside the clip.
 * Not the trailing edge: there the clip is what hides the word as it folds.
 */
const chipUi = computed(() => ({
  frame: "ps-2 -ms-2 py-2 -my-2",
  content: `transition-[gap] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none ${wide.value ? "gap-2" : "gap-1.5"}`,
}))
</script>

<template>
  <LpBadge
    :role="announce ? 'status' : undefined"
    :title="hideLabel ? word : undefined"
    :class="[rootClass, ring]"
    :tone="tone"
    :size="size"
    :ui="chipUi"
    :menu="false"
    :tabindex="tabindex"
    data-part="root"
    v-bind="rest"
    :data-lp-menu-host="mark"
    data-lp-status
    @contextmenu="host.onContextMenu"
  >
    <span :class="ui.light" aria-hidden="true" data-part="light">
      <!-- The halo is the same colour as the light and scales out from it, so
           it stays in step with a tone change instead of lagging a beat. -->
      <span
        :key="arrivals"
        :class="[ui.halo, haloClass]"
        data-part="halo"
        :data-lp-progress="pulsing ? '' : undefined"
        :data-lp-ambient="pulsing ? undefined : ''"
        :style="{ backgroundColor: TONE_COLOR[tone], '--lp-status-arrive': arriveCount }"
        @animationend="arriving = false"
      />
      <span
        :class="ui.dot"
        data-part="dot"
        :style="{ backgroundColor: TONE_COLOR[tone] }"
      />
    </span>
    <span v-if="hideLabel" class="sr-only">{{ word }}</span>
    <!-- The visible word folds sideways when `hideLabel` is switched, with the
         gap before it (pulled back by the negative margin), so the light ends
         exactly where it rests without a label. The margin and padding ease
         with the gap, so the word's distance from the light glides too. The
         chip's frame eases the width when the word itself changes. -->
    <LpCollapse :open="!hideLabel" axis="width" :class="['flex shrink-0 transition-[margin] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none', wide ? '-ms-2' : '-ms-1.5']">
      <span :class="['flex shrink-0 transition-[padding] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none', wide ? 'ps-2' : 'ps-1.5']">
        <LpRollingText :value="word" align="start" :class="ui.label || undefined" data-part="label" />
      </span>
    </LpCollapse>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </LpBadge>
</template>

<style>
/*
 * Unscoped and namespaced, like LpSkeleton's pulse. The keyframe is the kit's
 * halo (tokens.css): one animation name keeps every live light on a page
 * breathing in phase, because CSS animations are timed against the document
 * rather than against when each one mounted. A column of servers pulsing out
 * of step reads as flicker. A small light swells to 2.6x, the halo's default.
 */
.lp-status-halo--on {
  animation: lp-halo 2s cubic-bezier(0, 0, 0.2, 1) infinite;
}
/* Holds the last frame (scale out, opacity 0), so the halo rests unseen. */
.lp-status-halo--arrive {
  animation: lp-halo 2s cubic-bezier(0, 0, 0.2, 1) var(--lp-status-arrive, 3) both;
}

@media (prefers-reduced-motion: reduce) {
  .lp-status-halo--on,
  .lp-status-halo--arrive {
    animation: none;
    opacity: 0;
  }
}
</style>
