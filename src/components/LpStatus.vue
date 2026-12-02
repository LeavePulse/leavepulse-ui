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
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpBadge from "./LpBadge.vue"
import LpCollapse from "./LpCollapse.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import { TONE_COLOR, type MeterTone } from "./meter"
import { STATUS_LABELS, STATUS_LOOK, type StatusKind } from "./status"

const props = withDefaults(
  defineProps<{
    state: StatusKind
    /** The word shown, when the state's own name is not the right one ("Ready", "In a match"). */
    label?: string
    /** Overrides the state's tone, for an app whose "offline" is an alarm rather than a rest state. */
    tone?: MeterTone
    /** Overrides whether the light pulses. */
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
  }>(),
  { variant: "inline", size: "md", hideLabel: false, announce: false, pulse: undefined },
)

const names = useLabels<Record<StatusKind, string>>("status", STATUS_LABELS, () => props.labels)

const look = computed(() => STATUS_LOOK[props.state] ?? STATUS_LOOK.unknown)
const tone = computed(() => props.tone ?? look.value.tone)
const pulsing = computed(() => props.pulse ?? look.value.pulse)
const word = computed(() => props.label ?? names.value[props.state] ?? props.state)

const ui = useUi<StatusPart>(
  "status",
  () => ({
    root:
      props.variant === "pill"
        ? ""
        : [
            "inline-flex shrink-0 items-center align-middle font-medium leading-[1.2] whitespace-nowrap text-muted-strong",
            props.size === "sm" ? "gap-1.5 text-[11px]" : "gap-2 text-xs",
          ].join(" "),
    light: `relative inline-flex shrink-0 ${props.size === "sm" ? "size-1.5" : "size-2"}`,
    halo: "lp-status-halo absolute inset-0 rounded-full transition-[background-color,opacity] duration-(--duration-medium)",
    dot: "relative inline-flex size-full rounded-full transition-[background-color] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    label: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <component
    :is="variant === 'pill' ? LpBadge : 'span'"
    :role="announce ? 'status' : undefined"
    :title="hideLabel ? word : undefined"
    :class="rootClass"
    data-part="root" v-bind="variant === 'pill' ? { ...rest, tone, size } : rest"
    data-lp-status
  >
    <span :class="ui.light" aria-hidden="true" data-part="light">
      <!-- The halo is the same colour as the light and scales out from it, so
           it stays in step with a tone change instead of lagging a beat. -->
      <span
        :class="[ui.halo, pulsing ? 'lp-status-halo--on' : 'opacity-0']"
        data-part="halo"
        :style="{ backgroundColor: TONE_COLOR[tone] }"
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
         exactly where it rests without a label. -->
    <LpCollapse :open="!hideLabel" axis="width" :class="['flex shrink-0', size === 'sm' || variant === 'pill' ? '-ms-1.5' : '-ms-2']">
      <span :class="['flex shrink-0', size === 'sm' || variant === 'pill' ? 'ps-1.5' : 'ps-2']">
        <LpRollingText v-if="variant === 'pill'" :value="word" align="start" :class="ui.label || undefined" data-part="label" />
        <LpShift v-else axis="width" :class="ui.label || undefined" data-part="label">
          <LpRollingText :value="word" align="start" />
        </LpShift>
      </span>
    </LpCollapse>
  </component>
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

@media (prefers-reduced-motion: reduce) {
  .lp-status-halo--on {
    animation: none;
    opacity: 0;
  }
}
</style>
