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
 * - The active step is the one crossing the middle of the viewport; the others
 *   dim. The media swaps with a short cross-fade (none under reduced motion).
 * - `#step` draws a step's text instead of the title and description.
 * - On a phone the media sits above each step instead of beside them.
 */
import { prefersReducedMotion } from "../composables/easing"
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const props = defineProps<{
  steps: StickyStep[]
  /**
   * Class overrides per part: root, steps (the list of steps), step (one step),
   * stepMedia (the picture above a step on a phone), title, description,
   * aside (the column beside the steps), media (the sticky frame of the picture).
   */
  ui?: UiOverrides<StickyScrollPart>
}>()
const emit = defineEmits<{ (e: "change", step: StickyStep): void }>()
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
  const li = event.currentTarget as HTMLElement
  const smooth = !prefersReducedMotion(li.ownerDocument.defaultView ?? undefined)
  li.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" })
}

function observeSteps() {
  const host = list.value
  if (!host) return
  const win = host.ownerDocument.defaultView ?? window
  if (!("IntersectionObserver" in win)) return
  observer?.disconnect()
  observer = new win.IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        activate(Number((e.target as HTMLElement).dataset.index))
      }
    },
    { rootMargin: "-45% 0px -45% 0px" },
  )
  host.querySelectorAll("[data-index]").forEach((el) => observer!.observe(el))
}
onMounted(observeSteps)
// Steps that load or change later are watched too.
watch(() => props.steps.map((s) => s.id).join("\u0000"), () => nextTick(observeSteps))
onBeforeUnmount(() => observer?.disconnect())

const ui = useUi<StickyScrollPart>(
  "stickyScroll",
  () => ({
    root: "grid gap-8 md:grid-cols-2",
    steps: "m-0 flex list-none flex-col gap-[min(30svh,16rem)] p-0 py-[min(20svh,10rem)]",
    step: "transition-opacity duration-[var(--duration-medium)]",
    stepMedia: "mb-4 overflow-hidden rounded-card md:hidden",
    title: "m-0 text-xl font-semibold text-ink",
    description: "mt-2 text-muted",
    aside: "relative max-md:hidden",
    media: "sticky top-[15vh] overflow-hidden rounded-card",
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
        :class="[ui.step, i === active ? 'opacity-100' : 'opacity-40']"
        data-part="step"
      >
        <div :class="ui.stepMedia" data-part="stepMedia"><slot name="media" :step="step" :index="i" /></div>
        <slot name="step" :step="step" :index="i" :active="i === active">
          <h3 :class="ui.title" data-part="title">{{ step.title }}</h3>
          <p v-if="step.description" :class="ui.description" data-part="description">{{ step.description }}</p>
        </slot>
      </li>
    </ol>
    <div :class="ui.aside" data-part="aside">
      <div :class="ui.media" data-part="media">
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
      </div>
    </div>
  </div>
</template>
