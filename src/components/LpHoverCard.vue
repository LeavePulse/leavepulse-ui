<script lang="ts">
/** The hover card's parts, for its `ui` prop, `lpConfig({ ui: { hoverCard } })` and `[data-part]` CSS. */
export type HoverCardPart = "panel" | "body" | "arrow"
</script>

<script setup lang="ts">
/*
 * A preview card that opens when the pointer rests on something: a username
 * that shows the profile, a server name that shows its status, a link that
 * shows where it goes. Reading it costs a pause, not a click and a back.
 *
 *   <LpHoverCard>
 *     <template #trigger><a href="/u/ada">@ada</a></template>
 *     <ProfilePreview id="ada" />
 *   </LpHoverCard>
 *
 * Different from the neighbours on purpose:
 * - LpTooltip names or explains a control in a line of text; this holds a
 *   small layout (avatar, stats, actions) and waits longer before opening, so
 *   passing over a list of names does not flash a card at every row.
 * - LpPopover opens on a click and is a place to DO something; a hover card is
 *   a glance, and everything in it must also be reachable without it (the
 *   trigger usually links to the full page).
 *
 * Behaviour, built on reka's HoverCard:
 * - Opens after `openDelay` on hover, and on keyboard focus of the trigger,
 *   so it is not a mouse-only feature. Focus the browser does not show
 *   (`:focus-visible` off) does not open it: a popover opened with a click
 *   moves focus to its first control, and a card over that popover was never
 *   asked for.
 * - Stays open while the pointer travels to the card and over it, so a link
 *   or a button inside can be used; closes `closeDelay` after it leaves.
 * - Touch has no hover. With `touch="hold"` a press-and-hold opens the card
 *   (and that press does not also follow the link); a tap elsewhere closes it.
 *   `touch="none"` leaves touch alone, for triggers where a hold means
 *   something else (a drag handle, a context menu).
 * - A card opened near the edge of the window gets only the room left on that
 *   side. The card keeps its padding and the content scrolls inside it with the
 *   kit's own bar (LpScrollArea), not the browser's. Lay the content out in the
 *   slot, not in `panelClass`: the panel holds one scroll area.
 * - Under an LpTooltipProvider the cards are one travelling card
 *   (useTravelGroup): once one has opened, entering a neighbour's trigger
 *   opens its card at once (no `openDelay`), the open one is shut, and the new
 *   card springs over from where the old one stood, so running along a row
 *   of faces switches person without closing. Within the provider's
 *   `skipDelay` after a card closed, the next one still travels from it.
 *   Reduced motion: an instant swap.
 */
import {
  HoverCardArrow,
  HoverCardContent,
  HoverCardPortal,
  HoverCardRoot,
  HoverCardTrigger,
} from "reka-ui"
import { computed, mergeProps, ref, useAttrs, watch, type ComponentPublicInstance } from "vue"
import { mergeClass } from "../composables/useMergedClass"
import { useNudge } from "../composables/useNudge"
import { useTouchHold } from "../composables/useTouchHold"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isElement, useOutsideGuard, usePortalTarget } from "../composables/useView"
import { PANEL_FIT_FRAME, POPOVER_PANEL } from "./dropdown"
import LpScrollArea from "./LpScrollArea.vue"
import { useTravel } from "../composables/useTravelGroup"

const props = withDefaults(
  defineProps<{
    side?: "top" | "right" | "bottom" | "left"
    align?: "start" | "center" | "end"
    sideOffset?: number
    /**
     * Milliseconds the pointer rests before the card opens. Longer than a
     * tooltip's on purpose: a card is big, and one that opens while the
     * pointer is only passing by covers what the reader was heading for.
     */
    openDelay?: number
    /** Milliseconds after the pointer leaves before it closes: room to cross the gap to the card. */
    closeDelay?: number
    /** A small pointer from the card to its trigger, for a trigger in a dense row where the card could belong to a neighbour. */
    arrow?: boolean
    /** Touch: `hold` opens on press-and-hold; `none` leaves touch to the trigger. */
    touch?: "hold" | "none"
    /** How long a touch must be held to open, in ms. */
    holdDelay?: number
    /** Turn the card off: the trigger stays and behaves as itself. */
    disabled?: boolean
    /** Extra classes for the card (width, padding). Merged, so `w-80 p-0` replaces the defaults. */
    panelClass?: string
    /** Classes for the card's parts: panel (the card), body (the scroll area inside it), arrow. `panelClass` still wins over `ui.panel`. */
    ui?: UiOverrides<HoverCardPart>
  }>(),
  {
    side: "bottom",
    align: "center",
    sideOffset: 8,
    openDelay: 500,
    closeDelay: 200,
    arrow: false,
    touch: "hold",
    holdDelay: 450,
    disabled: false,
  },
)

// Controllable (v-model:open). Always held here, also uncontrolled, because a
// touch hold opens the card from outside reka's own hover handling.
const open = defineModel<boolean>("open", { default: false })

const ui = useUi<HoverCardPart>(
  "hoverCard",
  () => ({
    panel: mergeClass(POPOVER_PANEL, PANEL_FIT_FRAME, "z-(--z-popover) w-72 rounded-card p-4 text-sm text-ink outline-none"),
    body: "min-h-0",
    arrow: "fill-surface-raised",
  }),
  () => props.ui,
)

const panel = computed(() => mergeClass(ui.value.panel, props.panelClass))

const portalTo = usePortalTarget()
const guardOutside = useOutsideGuard()

// Press-and-hold opens the card on a touch screen, where there is no hover.
const hold = useTouchHold({ enabled: () => props.touch === "hold" && !props.disabled, delay: () => props.holdDelay, onHold: () => (open.value = true) })

watch(
  () => props.disabled,
  (off) => {
    if (!off) return
    hold.cancel()
    open.value = false
  },
)

// Several roots (trigger and portal), so Vue cannot hand attributes on by
// itself and dropped them: a trigger wrapped around this one from outside (an
// LpPopover's, as-child) lost its id, ARIA state and click, and its popover
// never opened. They go to the trigger, which merges them onto the slot's element.
defineOptions({ inheritAttrs: false })
// The caller's own listeners on the trigger run beside the hold's, not instead of them.
const attrs = useAttrs()
// Capture runs before reka's own focus listener on the same element, so a
// stopped event never reaches it.
function quietFocus(event: FocusEvent) {
  const target = event.currentTarget
  if (isElement(target) && !target.matches(":focus-visible")) event.stopImmediatePropagation()
}

const trigger = ref<ComponentPublicInstance | null>(null)
const nudged = useNudge(() => open.value, () => (isElement(trigger.value?.$el) ? (trigger.value.$el as HTMLElement) : null))
function onOpenChange(next: boolean) {
  if (next || !nudged()) open.value = next
}

const content = ref<ComponentPublicInstance | null>(null)
const travel = useTravel({
  lane: "cards",
  open,
  panel: () => {
    const el = content.value?.$el as Node | null | undefined
    return el && el.nodeType === 1 ? (el as HTMLElement) : null
  },
  close: () => (open.value = false),
})
// A neighbour's card is open or just closed: this one opens now and travels from it.
function skipDelay(event: PointerEvent) {
  if (event.pointerType !== "touch" && !props.disabled && travel.recent()) open.value = true
}
const triggerAttrs = computed(() => mergeProps(attrs, hold.handlers, { onFocusCapture: quietFocus, onPointerenter: skipDelay }))
</script>

<template>
  <slot v-if="disabled" name="trigger" />
  <HoverCardRoot v-else :open="open" @update:open="onOpenChange" :open-delay="openDelay" :close-delay="closeDelay">
    <HoverCardTrigger
      ref="trigger"
      as-child
      v-bind="triggerAttrs"
      :class="touch === 'hold' ? '[-webkit-touch-callout:none]' : undefined"
    >
      <slot name="trigger" />
    </HoverCardTrigger>
    <HoverCardPortal :to="portalTo">
      <HoverCardContent
        ref="content"
        :style="travel.style.value"
        :side="side"
        :align="align"
        :side-offset="sideOffset"
        :collision-padding="8"
        :class="panel"
        data-lp-hover-card
        data-part="panel"
        @pointer-down-outside="guardOutside"
        @escape-key-down="guardOutside"
      >
        <LpScrollArea floating :class="ui.body" data-part="body">
          <slot :close="() => (open = false)" />
        </LpScrollArea>
        <HoverCardArrow v-if="arrow" :width="14" :height="7" :class="ui.arrow" data-part="arrow" />
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>
