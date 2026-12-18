<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The carousel's parts, for its `ui` prop, `lpConfig({ ui: { carousel } })` and `[data-part]` CSS. */
export type CarouselPart = "root" | "frame" | "track" | "slide" | "arrow" | "footer" | "dots" | "dot" | "dotFill" | "play"

/** Wording of LpCarousel. `{n}` is a slide's number, `{total}` the count. */
export type CarouselLabels = {
  carousel: string
  slide: string
  previous: string
  next: string
  /** A dot's name. */
  goTo: string
  pause: string
  play: string
}
</script>

<script setup lang="ts" generic="T">
/*
 * A row of slides seen a few at a time: screenshots of a release, plans side
 * by side, a gallery of servers, onboarding cards.
 *
 *   <LpCarousel :items="shots" :per-view="1.15" autoplay>
 *     <template #default="{ item }"><img :src="item.src" :alt="item.alt" /></template>
 *   </LpCarousel>
 *
 * - The browser's own scrolling moves it, snapping slide by slide: a finger
 *   swipes, a trackpad slides, a mouse drags or turns the wheel. Arrows step
 *   a slide (a page with `step="page"`), dots jump.
 * - `perView` slides show at once; a fraction (1.15) lets the next one peek
 *   in, which is how a person knows there is more. `gap` between them.
 * - `v-model` is the first slide in view.
 * - `autoplay` (ms, or true for 5s) moves on by itself and rewinds at the
 *   end; it pauses while the pointer is over it, while anything in it has
 *   focus, while it is off screen or the tab hidden, and does not start under
 *   reduced motion. The active dot fills as the time runs, and a pause button
 *   stops it for good (WCAG 2.2.2).
 * - `limit` holds the person back from the slides after it: a step of an
 *   onboarding or a wizard that has to be answered before the next opens.
 *   Swipes, arrows, keys and autoplay stop there; the dots still show every
 *   slide, the later ones dimmed and inert.
 * - A region named a carousel, each slide a group "3 of 8". The track takes
 *   focus (a scrolling region the keyboard can reach); arrows move it while
 *   focus is in it (not in a field), and the slide reached is announced
 *   when the person moved it.
 */
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { useInView } from "../composables/useInView"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useScrollStrip } from "../composables/useScrollStrip"
import { nodeWindow } from "../composables/useView"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import PlayGlyph from "./PlayGlyph.vue"

const props = withDefaults(
  defineProps<{
    items: T[]
    /** Slides in view at once; a fraction lets the next one peek in. */
    perView?: number
    /** Space between slides, px. */
    gap?: number
    /** What the arrows move by: one slide, or a view's worth. */
    step?: "slide" | "page"
    /** Move on by itself every so many ms (true: 5000). */
    autoplay?: boolean | number
    arrows?: boolean
    dots?: boolean
    /**
     * The last slide (by index, as `v-model`) the person may reach; the ones
     * after it are not shown and their dots are dimmed and disabled. Raised,
     * the next slides open; lowered under the slide in view, the carousel
     * glides back to the new last one and `v-model` follows. Unset: all.
     */
    limit?: number
    /** Accessible name of the carousel. */
    label?: string
    labels?: Partial<CarouselLabels>
    /**
     * Classes per part: root, frame (the box around the track and arrows),
     * track (the scrolling row), slide, arrow (the previous / next buttons),
     * footer (the row under it), dots (their group), dot (a page's button),
     * dotFill (the active dot's filling bar), play (the play / pause button).
     */
    ui?: UiOverrides<CarouselPart>
  }>(),
  { perView: 1, gap: 16, step: "slide", autoplay: false, arrows: true, dots: true },
)

const index = defineModel<number>({ default: 0 })

const labels = useLabels<CarouselLabels>(
  "carousel",
  {
    carousel: "Carousel",
    slide: "{n} of {total}",
    previous: "Previous slide",
    next: "Next slide",
    goTo: "Go to slide {n}",
    pause: "Pause",
    play: "Play",
  },
  () => props.labels,
)

const track = ref<HTMLElement | null>(null)
const strip = useScrollStrip(track, { wheel: () => true, drag: () => true })

/* How many slides from the start `limit` lets the person see. */
const open = computed(() => (props.limit == null ? props.items.length : Math.max(1, Math.min(props.items.length, Math.floor(props.limit) + 1))))
/*
 * The slides on the track. It follows `open` at once when the limit rises; when
 * it falls under the slide in view, only once the glide back has come to rest,
 * or the browser would clamp the scroll and the row would jump.
 */
const shown = ref(open.value)
/* The last slide that can be first in view among `count`: past it the row has nothing more to show. */
const lastOf = (count: number) => Math.max(0, Math.ceil(count - props.perView))
const lastStart = computed(() => lastOf(Math.min(shown.value, open.value)))
const stepBy = computed(() => (props.step === "page" ? Math.max(1, Math.floor(props.perView)) : 1))
/* A dot per place a slide can start, locked ones included. */
const pages = computed(() => Array.from({ length: lastOf(props.items.length) + 1 }, (_, i) => i))

function slides(): HTMLElement[] {
  return [...(track.value?.querySelectorAll<HTMLElement>(":scope > [data-lp-carousel-slide]") ?? [])]
}
function rtl() {
  return !!track.value && nodeWindow(track.value).getComputedStyle(track.value).direction === "rtl"
}

/* Which slide stands at the start edge: the nearest one, read from the layout so RTL and snap need no arithmetic. */
let fromScroll = false
function readIndex() {
  const el = track.value
  if (!el) return
  const box = el.getBoundingClientRect()
  const right = rtl()
  let best = 0
  let bestDistance = Infinity
  slides().forEach((slide, i) => {
    const r = slide.getBoundingClientRect()
    const distance = Math.abs(right ? box.right - r.right : r.left - box.left)
    if (distance < bestDistance) {
      bestDistance = distance
      best = i
    }
  })
  const at = Math.min(best, lastStart.value)
  if (at !== index.value) {
    fromScroll = true
    index.value = at
  }
}
let scrollFrame = 0
/* Run once the track has stopped moving (no scroll for a while). */
const STILL_MS = 150
let stillTimer = 0
let whenStill: (() => void) | null = null
function armStill() {
  window.clearTimeout(stillTimer)
  if (whenStill) stillTimer = window.setTimeout(() => {
    const run = whenStill
    whenStill = null
    run?.()
  }, STILL_MS)
}
watch(open, (count) => {
  if (count >= shown.value) {
    shown.value = count
    return
  }
  if (index.value <= lastOf(count)) {
    shown.value = count
    return
  }
  whenStill = () => (shown.value = open.value)
  goTo(lastOf(count))
  armStill()
})
function onScroll() {
  armStill()
  if (!scrollFrame) {
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0
      readIndex()
    })
  }
}

const announced = useAnnounce()
function goTo(target: number, options: { announce?: boolean; smooth?: boolean } = {}) {
  const at = Math.max(0, Math.min(lastStart.value, target))
  const slide = slides()[at]
  const el = track.value
  if (!slide || !el) return
  const box = el.getBoundingClientRect()
  const r = slide.getBoundingClientRect()
  const delta = rtl() ? r.right - box.right : r.left - box.left
  const smooth = options.smooth ?? !prefersReducedMotion(nodeWindow(el))
  el.scrollBy({ left: delta, behavior: smooth ? "smooth" : "instant" })
  if (at !== index.value) index.value = at
  if (options.announce) announced.say(labels.value.slide.replace("{n}", String(at + 1)).replace("{total}", String(props.items.length)))
}
/* The right-click menu: the arrows and the pause, for a mouse that has not found them. */
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.previous, icon: "lucide:chevron-left", disabled: index.value <= 0, onSelect: () => previous() },
  { label: labels.value.next, icon: "lucide:chevron-right", disabled: index.value >= lastStart.value, onSelect: () => next() },
  ...(every.value ? [{ label: stopped.value ? labels.value.play : labels.value.pause, icon: stopped.value ? "lucide:play" : "lucide:pause", separatorBefore: true, onSelect: () => (stopped.value = !stopped.value) }] : []),
])

const previous = () => goTo(index.value - stepBy.value, { announce: true })
const next = () => goTo(index.value + stepBy.value, { announce: true })

// The app moved v-model: follow it.
watch(index, (at) => {
  if (fromScroll) {
    fromScroll = false
    return
  }
  goTo(at)
})

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (target.closest("input, textarea, select, [contenteditable='true']")) return
  const back = rtl() ? "ArrowRight" : "ArrowLeft"
  const forward = rtl() ? "ArrowLeft" : "ArrowRight"
  if (event.key === back) previous()
  else if (event.key === forward) next()
  else if (event.key === "Home") goTo(0, { announce: true })
  else if (event.key === "End") goTo(lastStart.value, { announce: true })
  else return
  event.preventDefault()
}

/* Autoplay: a timer per slide, held while anyone is looking closely. */
const every = computed(() => (props.autoplay === true ? 5000 : typeof props.autoplay === "number" ? props.autoplay : 0))
const stopped = ref(false)
const hovering = ref(false)
const focused = ref(false)
const { el: root, inView } = useInView()
const reduced = ref(false)
onMounted(() => (reduced.value = prefersReducedMotion()))
// A starting v-model other than the first slide: the track goes there at once, so it matches the dots.
onMounted(() => {
  if (index.value > 0) goTo(index.value, { smooth: false })
})
const playing = computed(
  () => every.value > 0 && !stopped.value && !hovering.value && !focused.value && inView.value && !reduced.value && props.items.length > 1,
)
let timer = 0
const cycle = ref(0) // restarts the dot's fill
function arm() {
  window.clearTimeout(timer)
  if (!playing.value) return
  cycle.value++
  timer = window.setTimeout(() => {
    goTo(index.value >= lastStart.value ? 0 : index.value + 1)
    arm()
  }, every.value)
}
watch([playing, index], arm)
onMounted(arm)
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  window.clearTimeout(stillTimer)
  cancelAnimationFrame(scrollFrame)
})

function onFocusout(event: FocusEvent) {
  const to = event.relatedTarget as Node | null
  if (!to || !root.value?.contains(to)) focused.value = false
}

const slideStyle = computed(() => ({
  flex: `0 0 calc((100% - ${props.gap}px * ${Math.max(0, Math.ceil(props.perView) - 1)}) / ${props.perView})`,
}))

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
useFocusKeeper(() => root.value as HTMLElement | null)
const ui = useUi<CarouselPart>(
  "carousel",
  () => ({
    root: "relative flex flex-col gap-3",
    frame: "group/carousel relative",
    track: "lp-scrollbar-none flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:scroll-auto",
    slide: "min-w-0 snap-start",
    arrow: "absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface-raised/90 text-ink shadow-md backdrop-blur outline-none lp-press hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/carousel:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100",
    footer: "flex items-center justify-center gap-3",
    dots: "flex items-center gap-1.5",
    dot: "relative h-1.5 overflow-hidden rounded-full outline-none transition-[width,background-color,opacity] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-40",
    dotFill: "absolute inset-y-0 start-0 rounded-full bg-ink",
    play: "size-6 rounded-full text-muted hover:text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <section
    ref="root"
    v-bind="rest"
    :class="rootClass"
    aria-roledescription="carousel"
    :aria-label="label ?? labels.carousel"
    data-lp-carousel
    data-part="root"
    @pointerenter="hovering = true"
    @pointerleave="hovering = false"
    @focusin="focused = true"
    @focusout="onFocusout"
    @keydown="onKeydown"
   @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <div :class="ui.frame" data-part="frame">
      <div
        ref="track"
        tabindex="0"
        data-part="track"
        :class="[ui.track, strip.dragging.value ? 'cursor-grabbing snap-none' : 'cursor-grab']"
        :style="{ gap: `${gap}px` }"
        @scroll.passive="onScroll"
      >
        <div
          v-for="(item, i) in items"
          v-show="i < shown"
          :key="i"
          role="group"
          aria-roledescription="slide"
          :aria-label="labels.slide.replace('{n}', String(i + 1)).replace('{total}', String(items.length))"
          :class="ui.slide"
          :style="slideStyle"
          data-lp-carousel-slide
          data-part="slide"
        >
          <slot :item="item" :index="i" :active="i >= index && i < index + perView" />
        </div>
      </div>

      <!-- Overlays, so they fade when `arrows` is switched: the arrow's own
           press transition (lp-press) carries the opacity. -->
      <TransitionGroup enter-from-class="opacity-0" leave-to-class="opacity-0">
      <template v-if="arrows && items.length > perView">
        <button
          key="previous"
          type="button"
          :class="[ui.arrow, 'start-2']"
          data-part="arrow"
          :aria-label="labels.previous"
          :disabled="index <= 0"
          data-lp-carousel-prev
          @click="previous"
        >
          <LpIcon name="lucide:chevron-left" :size="18" class="rtl:-scale-x-100" />
        </button>
        <button
          key="next"
          type="button"
          :class="[ui.arrow, 'end-2']"
          data-part="arrow"
          :aria-label="labels.next"
          :disabled="index >= lastStart"
          data-lp-carousel-next
          @click="next"
        >
          <LpIcon name="lucide:chevron-right" :size="18" class="rtl:-scale-x-100" />
        </button>
      </template>
      </TransitionGroup>
    </div>

    <!-- The footer folds away and back when `dots` is switched (and there is
         no autoplay button to keep it), taking the root's gap above it along
         (pulled back by the negative margin). -->
    <LpCollapse :open="(dots && pages.length > 1) || !!every" class="-mt-3">
    <div class="pt-3">
    <div :class="ui.footer" data-part="footer">
      <!-- Beside the autoplay button the dots fold sideways instead, with the
           gap between them; the row stays centred as it narrows. -->
      <LpCollapse :open="dots && pages.length > 1" axis="width" :class="['flex shrink-0', every ? '-me-3' : '']">
      <div :class="['flex shrink-0', every ? 'pe-3' : '']">
      <div :class="ui.dots" data-part="dots">
        <button
          v-for="p in pages"
          :key="p"
          type="button"
          data-part="dot"
          :class="[ui.dot, p === index ? 'w-6 bg-ink/20' : p > lastStart ? 'w-1.5 bg-ink/20' : 'w-1.5 bg-ink/20 hover:bg-ink/40']"
          :aria-label="labels.goTo.replace('{n}', String(p + 1))"
          :aria-current="p === index ? 'true' : undefined"
          :aria-disabled="p > lastStart ? 'true' : undefined"
          @click="p <= lastStart && goTo(p, { announce: true })"
        >
          <span
            v-if="p === index"
            :key="cycle"
            :class="[ui.dotFill, playing ? 'lp-carousel-fill' : 'w-full']"
            data-part="dotFill"
            :style="playing ? { animationDuration: `${every}ms` } : undefined"
          />
        </button>
      </div>
      </div>
      </LpCollapse>
      <LpButton
        v-if="every"
        variant="ghost" size="xs" square
        :class="ui.play"
        data-part="play"
        :aria-label="stopped ? labels.play : labels.pause"
        @click="stopped = !stopped"
      >
        <PlayGlyph :playing="!stopped" :size="12" />
      </LpButton>
    </div>
    </div>
    </LpCollapse>
    <LpLiveRegion :text="announced.text" />
      </div>
    </LpContextMenu>
  </section>
</template>

<style>
.lp-carousel-fill {
  width: 0;
  animation-name: lp-carousel-fill;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}
@keyframes lp-carousel-fill {
  to {
    width: 100%;
  }
}
</style>
