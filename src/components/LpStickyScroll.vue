<script lang="ts">
/** The sticky scroll's parts, for its `ui` prop, `lpConfig({ ui: { stickyScroll } })` and `[data-part]` CSS. */
export type StickyScrollPart = "root" | "steps" | "step" | "stepMedia" | "title" | "description" | "aside" | "media"

// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One step of LpStickyScroll. */
export interface StickyStep {
  id: string
  title: string
  description?: string
}
</script>

<script setup lang="ts">
/*
 * A product tour told by scrolling: steps of text go by on one side while the
 * picture beside them stays put and changes to match the step in view. For a
 * landing page's "how it works" and a launcher's first run.
 *
 *   <LpStickyScroll :steps="steps">
 *     <template #media="{ step }"><img :src="shots[step.id]" :alt="step.title" /></template>
 *   </LpStickyScroll>
 *
 * - The active step is the last one to have reached the middle of the viewport;
 *   the others dim. The media swaps with a short cross-fade (none under reduced motion).
 * - `#step` draws a step's text instead of the title and description.
 * - On a phone the media sits above each step instead of beside them; with
 *   `phone="pinned"` one picture stays at the top and changes, and the steps
 *   pass under it close together: a calmer read for a tour of a few short steps.
 */
import { prefersReducedMotion } from "../composables/easing"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import LpShift from "./LpShift.vue"
import { nodeWindow } from "../composables/realm"
import { scrollParent } from "../composables/scroll"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  steps: StickyStep[]
  /**
   * Below `md`, where there is no room beside the steps. `each` (default):
   * every step under its own picture, a screen's breath apart. `pinned`: one
   * picture stuck to the top (under LpAppShell's header) that changes with the
   * step, and the steps' text under it with an ordinary gap.
   * Its frame keeps the height of the tallest picture shown so far.
   */
  phone?: "each" | "pinned"
  /**
   * Class overrides per part: root, steps (the list of steps), step (one step),
   * stepMedia (the picture above a step on a phone), title, description,
   * aside (the column beside the steps), media (the sticky frame of the picture).
   */
  ui?: UiOverrides<StickyScrollPart>
}>()
const emit = defineEmits<{ (e: "change", step: StickyStep): void }>()
const pinned = computed(() => props.phone === "pinned")
const active = ref(0)
const list = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | undefined

function activate(i: number) {
  if (i === active.value) return
  active.value = i
  const step = props.steps[i]
  if (step) emit("change", step)
}
/* Focus inside a step (Tab to its link) makes it the step shown, and brings it to the middle as scrolling would. */
function onFocusIn(event: FocusEvent, i: number) {
  activate(i)
  held = null
  const li = event.currentTarget as HTMLElement
  const smooth = !prefersReducedMotion(li.ownerDocument.defaultView ?? undefined)
  // Pinned, the step only has to come out from under the picture, if it is there.
  if (pinnedNow(nodeWindow(li))) {
    li.style.scrollMarginTop = `${(mediaEl.value?.offsetHeight ?? 0) + LINE_GAP}px`
    li.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" })
    return
  }
  held = { index: i, off: fromMiddle(li) }
  li.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" })
}

/*
 * A focused step stays the one shown on its way to the middle, past the steps
 * between, and at the page's end, where the last ones cannot get that far.
 * Scrolling away from it hands the choice back to the position.
 */
let held: { index: number; off: number } | null = null
const scrollerOf = (el: HTMLElement) => scrollParent(el) ?? (el.ownerDocument.scrollingElement as HTMLElement | null)

/** How far the page still has to scroll for the step to stand in the middle, or as near it as there is room for. */
function fromMiddle(step: HTMLElement): number {
  const scroller = scrollerOf(step)
  if (!scroller) return 0
  const own = scrollParent(step)?.getBoundingClientRect()
  const box = step.getBoundingClientRect()
  const middle = own ? own.top + own.height / 2 : nodeWindow(step).innerHeight / 2
  const to = scroller.scrollTop + box.top + box.height / 2 - middle
  return Math.abs(Math.min(Math.max(to, 0), scroller.scrollHeight - scroller.clientHeight) - scroller.scrollTop)
}
function holds(): boolean {
  const step = held && list.value?.querySelector<HTMLElement>(`:scope > [data-index="${held.index}"]`)
  if (!held || !step) return false
  const off = fromMiddle(step)
  // Until it gets there the scroll it interrupted may still carry the page the other way for a few frames.
  if (off > held.off + (held.off <= 2 ? 2 : nodeWindow(step).innerHeight / 4)) {
    held = null
    return false
  }
  held.off = Math.min(held.off, off)
  return true
}

/*
 * Read from where the steps stand, not from which one crossed the middle: a
 * page scrolled fast, or on a busy machine, goes past a step between two
 * frames and may stop in the gap after it, and the step shown was then one
 * long gone.
 */
function pick() {
  frame = 0
  const host = list.value
  if (!host) return
  const win = nodeWindow(host)
  if (pinnedNow(win)) return pickPinned()
  if (holds()) return
  const line = win.innerHeight * 0.55
  let at = 0
  for (const step of host.querySelectorAll<HTMLElement>(":scope > [data-index]"))
    if (step.getBoundingClientRect().top <= line) at = Number(step.dataset.index)
  activate(at)
}

/*
 * Pinned on a phone the steps are short and stand close together, so several
 * cross the middle of the screen at once. The step shown is the last one whose
 * top has reached a line just under the picture, and as the page runs out of
 * room to scroll the line comes down to the foot of the screen: every step has
 * its turn even in a tour that ends the page.
 */
const mediaEl = ref<HTMLElement | null>(null)
const LINE_GAP = 32
let frame = 0
const pinnedNow = (win: Window) => pinned.value && !win.matchMedia("(min-width: 48rem)").matches
function pickPinned() {
  const host = list.value
  const media = mediaEl.value
  if (!host || !media) return
  const win = nodeWindow(host)
  const scroller = scrollerOf(host)
  const foot = scrollParent(host)?.getBoundingClientRect().bottom ?? win.innerHeight
  const under = media.getBoundingClientRect().bottom
  const room = scroller ? scroller.scrollHeight - scroller.clientHeight : 0
  const reach = Math.min(room, Math.max(0, foot - under))
  const left = scroller ? Math.max(0, room - scroller.scrollTop) : 0
  const line = under + LINE_GAP + (reach > 0 ? Math.max(0, 1 - left / reach) * (foot - under) : 0)
  let at = 0
  for (const step of host.querySelectorAll<HTMLElement>(":scope > [data-index]"))
    if (step.getBoundingClientRect().top <= line) at = Number(step.dataset.index)
  activate(at)
}
/*
 * The line hangs under the picture, so a picture of another height moves it:
 * a taller one could pick the next step, whose shorter picture picked this one
 * back, over and over for as long as the page rested there. The frame keeps
 * the greatest height it has had at this width, so the choice only goes one way.
 */
const tallest = ref(0)
let sizes: ResizeObserver | undefined
let framed = 0
function measureFrame() {
  const media = mediaEl.value
  if (!media) return
  if (!pinnedNow(nodeWindow(media))) {
    framed = tallest.value = 0
    return
  }
  const { width, height } = media.getBoundingClientRect()
  if (Math.abs(width - framed) > 0.5) {
    framed = width
    if (tallest.value) {
      tallest.value = 0
      return void nextTick(measureFrame)
    }
  }
  if (height > tallest.value + 0.5) tallest.value = height
  repick()
}
onMounted(() => {
  const media = mediaEl.value
  const win = media && (media.ownerDocument.defaultView ?? window)
  if (!media || !win || !("ResizeObserver" in win)) return
  sizes = new win.ResizeObserver(measureFrame)
  sizes.observe(media)
})
onBeforeUnmount(() => sizes?.disconnect())
function repick() {
  if (!frame) frame = requestAnimationFrame(pick)
}
function onScroll(event: Event) {
  if (list.value && (event.target as Node).contains(list.value)) repick()
}
let stopScroll = () => {}
onMounted(() => {
  const doc = list.value?.ownerDocument
  if (!doc) return
  // Capture: whichever box scrolls the tour, the page or one of its own.
  doc.addEventListener("scroll", onScroll, { capture: true, passive: true })
  stopScroll = () => doc.removeEventListener("scroll", onScroll, true)
  repick()
})
onBeforeUnmount(() => {
  stopScroll()
  cancelAnimationFrame(frame)
})

function observeSteps() {
  const host = list.value
  if (!host) return
  const win = host.ownerDocument.defaultView ?? window
  if (!("IntersectionObserver" in win)) return
  observer?.disconnect()
  // What moves the steps without a scroll: a picture that loads, a resized window.
  observer = new win.IntersectionObserver(repick, { rootMargin: "-45% 0px -45% 0px" })
  host.querySelectorAll("[data-index]").forEach((el) => observer!.observe(el))
}
onMounted(observeSteps)
// Steps that load or change later are watched too.
watch(() => props.steps.map((s) => s.id).join("\u0000"), () => nextTick(observeSteps))
onBeforeUnmount(() => observer?.disconnect())

const ui = useUi<StickyScrollPart>(
  "stickyScroll",
  () => ({
    root: pinned.value ? "flex flex-col gap-6 md:grid md:grid-cols-2 md:gap-8" : "grid gap-8 md:grid-cols-2",
    steps: `m-0 flex list-none flex-col p-0 ${pinned.value ? "gap-8 pb-[min(20svh,10rem)] md:gap-[min(30svh,16rem)] md:py-[min(20svh,10rem)]" : "gap-[min(30svh,16rem)] py-[min(20svh,10rem)]"}`,
    // Waiting steps stand back but stay readable; `opacity-*` here changes how far.
    step: "opacity-60 transition-opacity duration-[var(--duration-medium)] aria-[current=step]:opacity-100",
    stepMedia: "mb-4 overflow-hidden rounded-card md:hidden",
    title: "m-0 text-xl font-semibold text-ink",
    description: "mt-2 text-muted",
    aside: pinned.value ? "relative max-md:sticky max-md:top-[var(--lp-shell-top,0px)] max-md:z-[1] max-md:order-first" : "relative max-md:hidden",
    media: pinned.value ? "overflow-hidden rounded-card md:sticky md:top-[15vh]" : "sticky top-[15vh] overflow-hidden rounded-card",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-sticky-scroll data-part="root">
    <ol ref="list" :class="ui.steps" data-part="steps">
      <li
        v-for="(step, i) in steps"
        :key="step.id"
        :data-index="i"
        @focusin="onFocusIn($event, i)"
        :aria-current="i === active ? 'step' : undefined"
        :class="ui.step"
        data-part="step"
      >
        <div v-if="!pinned" :class="ui.stepMedia" data-part="stepMedia"><slot name="media" :step="step" :index="i" /></div>
        <slot name="step" :step="step" :index="i" :active="i === active">
          <h3 :class="ui.title" data-part="title">{{ step.title }}</h3>
          <p v-if="step.description" :class="ui.description" data-part="description">{{ step.description }}</p>
        </slot>
      </li>
    </ol>
    <div ref="mediaEl" :class="ui.aside" :style="tallest ? { minHeight: `${tallest}px` } : undefined" data-part="aside">
      <!-- Pinned, the picture pushes the steps under it: one of another height eases them there. -->
      <component :is="pinned ? LpShift : 'div'" :class="ui.media" data-part="media">
        <Transition
          mode="out-in"
          enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
          enter-from-class="opacity-0 scale-[0.98]"
          leave-active-class="transition-opacity duration-[var(--duration-fast)] motion-reduce:transition-none"
          leave-to-class="opacity-0"
        >
          <div :key="steps[active]?.id">
            <slot v-if="steps[active]" name="media" :step="steps[active]!" :index="active" />
          </div>
        </Transition>
      </component>
    </div>
  </div>
</template>
