<script lang="ts">
/** The marquee's parts, for its `ui` prop, `lpConfig({ ui: { marquee } })` and `[data-part]` CSS. */
export type MarqueePart = "root" | "track"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpMarquee. */
export type MarqueeLabels = {
  /** The row's name; it also says how to stop it. */
  label: string
}
</script>

<script setup lang="ts">
/*
 * A row (or column) that scrolls on its own, round and round: partner logos,
 * games supported, testimonials, a news ticker in the launcher.
 *
 *   <LpMarquee :duration="30"><img v-for="l in logos" :src="l" /></LpMarquee>
 *
 * - `duration` is seconds for one full pass; `reverse` runs the other way;
 *   `vertical` scrolls up. It pauses under the pointer and while focus is
 *   inside (`pause-on-hover=false` keeps it going).
 * - The edges fade (`fade=false` drops it). The copy that makes the loop
 *   seamless is hidden from screen readers and the keyboard.
 * - Under reduced motion it stands still and scrolls by hand instead.
 * - The row itself takes focus (named by `labels.label`), and focus stops it:
 *   content that moves for longer than five seconds must be stoppable by
 *   keyboard too (WCAG 2.2.2), even when nothing in it is focusable.
 */
import { useAmbientLoop } from "../composables/ambient"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = withDefaults(
  defineProps<{
    duration?: number
    reverse?: boolean
    vertical?: boolean
    pauseOnHover?: boolean
    fade?: boolean
    /** Space between items, any CSS length. */
    gap?: string
    labels?: Partial<MarqueeLabels>
    /** Class overrides per part: root (the scrolling region), track (each of the two copies of the items that run along it). */
    ui?: UiOverrides<MarqueePart>
  }>(),
  { duration: 30, reverse: false, vertical: false, pauseOnHover: true, fade: true, gap: "2.5rem" },
)

const labels = useLabels<MarqueeLabels>("marquee", { label: "Scrolling list — focus to pause" }, () => props.labels)

const ui = useUi<MarqueePart>(
  "marquee",
  () => ({
    root: [
      "lp-marquee group/marquee relative flex overflow-hidden rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:overflow-auto",
      props.vertical ? "flex-col" : "flex-row",
      props.fade ? (props.vertical ? "[mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]" : "[mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]") : "",
    ].join(" "),
    track: "lp-marquee__track",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// The tracks run only on screen and while the window is not idle; the items' own motion is theirs.
const { el, attrs: loop } = useAmbientLoop({ self: true })
</script>

<template>
  <div
    ref="el"
    v-bind="rest"
    :class="rootClass"
    :style="{ '--lp-marquee-gap': gap, '--lp-marquee-duration': `${duration}s` }"
    :data-vertical="vertical || undefined"
    :data-reverse="reverse || undefined"
    :data-pause="pauseOnHover || undefined"
    tabindex="0"
    role="region"
    :aria-label="labels.label"
    data-lp-marquee
    data-part="root"
  >
    <div v-for="copy in 2" :key="copy" :class="ui.track" data-part="track" :aria-hidden="copy === 2 ? 'true' : undefined" :inert="copy === 2 || undefined" v-bind="loop">
      <slot />
    </div>
  </div>
</template>

<style>
.lp-marquee {
  gap: var(--lp-marquee-gap);
}
.lp-marquee__track {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-around;
  gap: var(--lp-marquee-gap);
  min-width: 100%;
  animation: lp-marquee-x var(--lp-marquee-duration) linear infinite;
}
.lp-marquee[data-vertical] .lp-marquee__track {
  flex-direction: column;
  min-width: 0;
  min-height: 100%;
  animation-name: lp-marquee-y;
}
/* Right to left the copy sits to the left of the first track: the row runs the other way. */
.lp-marquee:dir(rtl):not([data-vertical]) .lp-marquee__track {
  animation-name: lp-marquee-x-rtl;
}
.lp-marquee[data-reverse] .lp-marquee__track {
  animation-direction: reverse;
}
.lp-marquee[data-pause]:hover .lp-marquee__track,
.lp-marquee:focus-within .lp-marquee__track {
  animation-play-state: paused;
}
@keyframes lp-marquee-x {
  to {
    transform: translateX(calc(-100% - var(--lp-marquee-gap)));
  }
}
@keyframes lp-marquee-x-rtl {
  to {
    transform: translateX(calc(100% + var(--lp-marquee-gap)));
  }
}
@keyframes lp-marquee-y {
  to {
    transform: translateY(calc(-100% - var(--lp-marquee-gap)));
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-marquee__track {
    animation: none;
  }
  .lp-marquee__track[aria-hidden] {
    display: none;
  }
}
</style>
