<script lang="ts">
/** The disclosure's parts, for its `ui` prop, `lpConfig({ ui: { disclosure } })` and `[data-part]` CSS. */
export type DisclosurePart = "root" | "trigger" | "icon" | "label" | "chevron" | "body"

// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
import { usePaletteAction, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Collapsible "show more" section built on reka Collapsible. The trigger is a
 * full-width row with a chevron that rotates open; the body folds open and shut
 * through LpCollapse.
 *
 * reka still owns the state and the trigger (aria-expanded, keyboard, the
 * controlled/uncontrolled split below), but not the body. Its content part
 * played fixed keyframes towards a height it measured once, so toggling again
 * mid-way snapped to the far end before turning back; LpCollapse folds from
 * whatever size the box has at that moment. The body therefore is not reka's
 * CollapsibleContent, which leaves the trigger's aria-controls empty: the
 * trigger is handed the body's id directly.
 *
 * `scrollIntoView` opts the block into auto-revealing itself: when it opens, the
 * root is smoothly scrolled into the nearest scroll container so the freshly
 * shown content isn't left below the fold.
 */
import { CollapsibleRoot, CollapsibleTrigger } from "reka-ui"
import { type ComponentPublicInstance, computed, getCurrentInstance, nextTick, ref, useId } from "vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    palette?: PaletteControlOptions
    /** Controlled open state. Omit to let the component own it (with `defaultOpen`). */
    open?: boolean
    defaultOpen?: boolean
    /** Trigger label (or use the #trigger slot for richer content). */
    label?: string
    /** Optional iconify name shown left of the label. */
    icon?: string
    /**
     * On open, smooth-scroll the block to the top of the nearest scroll
     * container so its content isn't left below the fold. Fires immediately,
     * in parallel with the expand.
     */
    scrollIntoView?: boolean
    /** Class overrides per part: root (the framed block), trigger (the header row), icon, label, chevron, body (the padded content under the header). */
    ui?: UiOverrides<DisclosurePart>
  }>(),
  { palette: undefined, defaultOpen: false, scrollIntoView: false },
)

const emit = defineEmits<{ (e: "update:open", value: boolean): void }>()

/*
 * Vue casts an absent Boolean prop to `false`, so `open` alone cannot say whether
 * the caller controls this block. Passing that `false` straight to reka pins the
 * block shut: it reads a controlled-closed collapsible, and the trigger stops
 * doing anything at all — `defaultOpen` never gets a say. So control is decided
 * by whether the attribute was actually handed to us, and the uncontrolled case
 * passes `undefined`, which is what reka checks for.
 */
const instance = getCurrentInstance()
const controlled = computed(() => {
  const raw = instance?.vnode.props
  return Boolean(raw && ("open" in raw || "onUpdate:open" in raw))
})
const rootOpen = computed(() => (controlled.value ? props.open : undefined))

// reka's CollapsibleRoot renders a real element but exposes it as a component
// instance, so reach through $el for the DOM node we scroll into view.
const root = ref<ComponentPublicInstance | null>(null)

const bodyId = useId()

/*
 * The body's drift-in is a mount animation of the panel, so it plays when the
 * body is created by an open, and never again on that element: a reopen in the
 * middle of a close lands on the same panel and carries on from where it is.
 * A block that starts open should simply be there, as reka's content did, so
 * the drift is armed only once the first body is gone.
 */
const drift = ref(!(controlled.value ? props.open : props.defaultOpen))

function onToggle(value: boolean) {
  emit("update:open", value)
  if (value && props.scrollIntoView) {
    // Scroll immediately, in parallel with the expand. nextTick only waits for
    // reka to flip data-state; the header's position is stable while the body
    // grows, so pinning the block's top to the viewport top with a smooth scroll
    // feels instant and reveals the content as it animates open.
    nextTick(() => {
      const el = root.value?.$el as HTMLElement | undefined
      el?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }
}

// The disclosure carries a bordered control frame; stacking several into one list means removing the per-item border from the outside.
/*
 * shrink-0 is load-bearing inside a flex column.
 *
 * A disclosure is nearly always in one — the body of a dialog, a settings
 * column, a form. A flex item defaults to `flex-shrink: 1`, so when that column
 * runs out of room every child is squeezed, and this one hides the evidence
 * with its own `overflow-hidden`: measured in a dialog whose content overflows,
 * the root sat at 22px while the trigger inside it was 40px — a header cut in
 * half, spilling past the panel, and snapping back and forth by 20px as the
 * surrounding layout settled.
 *
 * A collapsible owns its height: closed it is exactly its header, open it is
 * the header plus the animating body. Nothing outside gets to shorten that —
 * the column it sits in is the thing that should scroll instead.
 */
const ui = useUi<DisclosurePart>(
  "disclosure",
  () => ({
    root: "shrink-0 overflow-hidden rounded-control border border-line bg-surface-soft",
    trigger:
      "group flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    icon: "text-muted",
    label: "min-w-0 flex-1 text-left",
    chevron: "text-muted transition-transform duration-[var(--duration-fast)] group-data-[state=open]:rotate-180",
    body: "grid gap-2.5 px-3 pt-1 pb-3 motion-reduce:animate-none",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

usePaletteAction({ label: () => props.label, element: () => (root.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>("button"), disabled: () => false })
</script>

<template>
  <CollapsibleRoot
    ref="root"
    :open="rootOpen"
    :default-open="defaultOpen"
    :class="rootClass"
    data-lp-disclosure
    data-part="root"
    v-bind="rest"
    @update:open="onToggle"
  >
    <template #default="{ open: isOpen }">
      <CollapsibleTrigger
        :aria-controls="bodyId"
        :class="ui.trigger"
        data-part="trigger"
      >
        <LpIcon v-if="icon" :name="icon" :size="14" :class="ui.icon" data-part="icon" />
        <span :class="ui.label" data-part="label">
          <slot name="trigger">{{ label }}</slot>
        </span>
        <LpIcon
          name="lucide:chevron-down"
          :size="16"
          :class="ui.chevron"
          data-part="chevron"
        />
      </CollapsibleTrigger>

      <LpCollapse :id="bodyId" :open="isOpen" @closed="drift = true">
        <!--
          The fold (height + fade) lives on LpCollapse; the inner panel also
          drifts up 4px so the content eases in rather than snapping into
          place, slightly behind the expand for a settled feel.

          The bottom padding matches the sides rather than exceeding them: a taller
          gap under the content reads as the block having been cut off short, and
          with a control in there (a field, a row of buttons) the extra space below
          it looked like a mistake next to the 12px at either side. The top stays
          smaller because the trigger's own padding already separates the two.
        -->
        <div
          :class="[ui.body, drift ? 'animate-[rise-in_300ms_var(--ease-emphasized)] [--rise:-4px]' : '']"
          data-part="body"
        >
          <slot />
        </div>
      </LpCollapse>
    </template>
  </CollapsibleRoot>
</template>
