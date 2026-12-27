<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The stepper's parts, for its `ui` prop, `lpConfig({ ui: { stepper } })` and `[data-part]` CSS. */
export type StepperPart = "root" | "step" | "mark" | "label" | "connector"

/** What a screen reader hears after a step's name. */
export interface StepperLabels extends Record<string, string> {
  /** A finished step. */
  completed: string
  /** The step the flow is on. */
  current: string
}
</script>

<script setup lang="ts">
import { computed } from "vue"
import LpStepMark from "./LpStepMark.vue"
import StepConnector from "./StepConnector.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"
import { stepIsNavigable, stepValue, type StepperNavigable } from "./stepper"

export interface Step {
  label: string
  /** Stable id, for flows whose steps are addressed by name rather than order. */
  key?: string
  /** Replaces the step number while the step is pending or current. */
  icon?: string
}

const props = withDefaults(defineProps<{
  steps: Step[]
  /**
   * The active step: an index, or a step `key` for keyed flows.
   */
  current: number | string
  /**
   * Which steps count as done. Omit it and everything before `current` is
   * complete, which is the linear case. Pass keys (or indices) when a flow can
   * finish steps out of order — a verification that succeeds before its
   * prerequisite is filled in, say.
   */
  completed?: Array<string | number>
  /** Classes for the parts: root (the list), step (one step), mark (its number or tick), label (its name), connector (the line to the next). */
  ui?: UiOverrides<StepperPart>
  /**
   * The right-click menu, for a stepper bound with `v-model:current`: Go to
   * step (each step, the current one ticked) and Start over. False leaves the
   * browser's own menu. Words: scope "menu".
   */
  menu?: boolean
  /** The app's own items, below the stepper's. */
  menuItems?: ContextMenuItemDef[]
  /**
   * Steps a click (or Enter / Space) goes back to, with `v-model:current`:
   * `true` or `"completed"` the finished ones, `"all"` any step but the current.
   */
  navigable?: StepperNavigable
  /** Words read after a step's name by a screen reader (scope "stepper"). */
  labels?: Partial<StepperLabels>
  /** `v-model:current`: the menu moves to the step picked (its key when `current` is one, else its index). */
  "onUpdate:current"?: (value: number | string) => void
}>(), { menu: true, navigable: false })

const text = useLabels<StepperLabels>("stepper", { completed: "completed", current: "current step" }, () => props.labels)

const move = (i: number) => props["onUpdate:current"]?.(stepValue(props.current, props.steps, i))

/* Loaded on the first right-click; only a stepper the app lets the menu move has one. */
const stepMenu = useMenuHost(
  () => !!props["onUpdate:current"] && props.steps.length > 0,
  (items) => {
    const l = items.labels.value
    return joinMenus(
      [
        {
          label: l.goToStep,
          icon: "lucide:list",
          children: props.steps.map((step, i) => ({ label: `${i + 1}. ${step.label}`, selected: isCurrent(i), onSelect: () => move(i) })),
        },
        { label: l.startOver, icon: "lucide:rotate-ccw", disabled: currentIndex.value === 0, onSelect: () => move(0) },
      ],
      props.menuItems,
    )
  },
  { enabled: () => props.menu },
)

const ui = useUi<StepperPart>(
  "stepper",
  () => ({
    root: "@container flex w-full min-w-0 items-center gap-2",
    step: "flex min-w-0 flex-1 items-center gap-2 last:flex-none",
    mark: "size-7 text-xs",
    label: "block truncate pl-2 text-sm transition-colors duration-[var(--duration-medium)]",
    connector: "h-px",
  }),
  () => props.ui,
)

const currentIndex = computed(() => {
  if (typeof props.current === "number") return props.current
  return props.steps.findIndex((s) => s.key === props.current)
})

function isCompleted(step: Step, i: number): boolean {
  if (!props.completed) return i < currentIndex.value
  return props.completed.includes(i) || (!!step.key && props.completed.includes(step.key))
}

function isCurrent(i: number): boolean {
  return i === currentIndex.value
}

function canGo(step: Step, i: number): boolean {
  const state = isCurrent(i) ? "current" : isCompleted(step, i) ? "completed" : "pending"
  return stepIsNavigable(props.navigable, state, !!props["onUpdate:current"])
}

// A step to go back to: its name takes the brand colour on hover, and keyboard
// focus draws the ring every kit button has.
const NAV =
  "group/step-nav cursor-pointer rounded-control text-start outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring"

// The stepper spaces its steps evenly; a compact wizard header needs that spacing under the consumer's control.
/*
 * In a narrow container the step to do now takes the width its name needs and
 * the others keep their mark and share the rest as connector. An equal share
 * each cut the one name left on show.
 */
const NARROW_STEP =
  "transition-[flex-shrink] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none @max-md:basis-auto"

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <ol
    :class="rootClass"
    data-lp-stepper
    data-part="root"
    v-bind="rest"
    @contextmenu="stepMenu.onContextMenu">
    <!-- First, so the last step stays the list's last child (its `last:` style). -->
    <li v-if="stepMenu.wanted.value" hidden><LazyMenu v-bind="stepMenu.props" /></li>
    <li
      v-for="(step, i) in steps"
      :key="step.key ?? i"
      :class="[ui.step, NARROW_STEP, isCurrent(i) ? '@max-md:shrink' : '@max-md:shrink-0']"
      data-part="step"
      :aria-current="isCurrent(i) ? 'step' : undefined"
    >
      <!-- A step the app lets a click go back to is a real button around the
           mark and the name, so Tab reaches it and Enter / Space press it; the
           others keep the plain box, the same layout either way. -->
      <component
        :is="canGo(step, i) ? 'button' : 'div'"
        :type="canGo(step, i) ? 'button' : undefined"
        :class="['flex min-w-0 items-center', canGo(step, i) && NAV]"
        :data-lp-step-nav="canGo(step, i) || undefined"
        @click="canGo(step, i) && move(i)"
      >
        <!-- The kit's step mark, as a wizard draws it: the number turns into the
             tick rather than swapping for it. -->
        <LpStepMark
          variant="step"
          :status="isCompleted(step, i) ? 'success' : isCurrent(i) ? 'current' : 'pending'"
          :number="i + 1"
          :icon="step.icon"
          :class="ui.mark"
        />
        <!-- Where only the current step has room for its name (a narrow
             container), the others fold their label to nothing rather than
             dropping it in one frame: the row slides instead of jumping when
             the step changes. Folded, the words stay in the reading order. -->
        <span
          class="grid min-w-0 grid-cols-[1fr] transition-[grid-template-columns,opacity] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
          :class="!isCurrent(i) && '@max-md:grid-cols-[0fr] @max-md:opacity-0'"
        >
          <!-- relative: the label's screen-reader text is absolutely placed,
               and only a positioned box clips it; without it a folded step's
               text sat past the row's end and widened a phone's page. -->
          <span class="relative min-w-0 overflow-hidden">
            <span
              :class="[ui.label, isCompleted(step, i) || isCurrent(i) ? 'text-ink' : 'text-muted', canGo(step, i) && 'group-hover/step-nav:text-brand']"
              data-part="label"
            >
              {{ step.label }}
              <!-- Status for screen readers; the colour/check are visual only. -->
              <span class="sr-only">{{
                isCompleted(step, i)
                  ? `(${text.completed})`
                  : isCurrent(i)
                    ? `(${text.current})`
                    : ""
              }}</span>
            </span>
          </span>
        </span>
      </component>
      <!-- The connector fills from the step it leaves towards the next one,
           so finishing a step reads as moving forward. -->
      <StepConnector v-if="i < steps.length - 1" :filled="isCompleted(step, i)" :class="ui.connector" data-part="connector" />
    </li>
  </ol>
</template>
