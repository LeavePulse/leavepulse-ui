<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** LpChatThread's parts, for its `ui` prop, `lpConfig({ ui: { chatThread } })` and `[data-part]` CSS. */
export type ChatThreadPart = "root" | "scroller" | "list" | "older" | "jump"

/** Wording of LpChatThread. */
export type ChatThreadLabels = {
  /** The button that scrolls back down to the newest turn. */
  jumpToLatest: string
  /** Read out and shown while older turns load. */
  loadingOlder: string
  /** The list's name for assistive tech. */
  thread: string
}
</script>

<script setup lang="ts">
/*
 * A chat's turns in a column that keeps the newest in view: put LpChatMessage
 * turns (or anything) in it, and give it a height.
 *
 *   <LpChatThread class="h-[60vh]" :has-older="more" :load-older="fetchEarlier">
 *     <LpChatMessage v-for="m in messages" :key="m.id" v-bind="m" />
 *   </LpChatThread>
 *
 * - It sticks to the bottom: while an answer streams in (the content grows)
 *   it follows the last line. Scrolling up, even a little past `threshold`,
 *   lets go, so a reader going back is not pulled down; reaching the bottom
 *   again sticks once more.
 * - Let go, a "Jump to latest" button rises over the bottom edge and scrolls
 *   down smoothly (End does the same with focus in the thread).
 * - `loadOlder` is called when the reader nears the top while `hasOlder`;
 *   the turns it adds above are kept out of the way: what was on screen
 *   stays where it was. A loader shows above while it works.
 * - Opens at the bottom. `scrollToBottom()` and `stuck` are exposed.
 * - The list is a `log` region (`aria-live` polite): new turns are read out,
 *   streaming ones once their text settles (LpChatMessage is `aria-busy`).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpLoader from "./LpLoader.vue"
import PanelScrollbar from "./PanelScrollbar.vue"

const props = withDefaults(
  defineProps<{
    /** More turns exist above the first one shown. */
    hasOlder?: boolean
    /** Fetch and add the turns above; the thread waits for it and keeps the reader's place. */
    loadOlder?: () => unknown
    /** Px from the bottom that still counts as at the bottom, 0..400. */
    threshold?: number
    /** Px from the top where `loadOlder` is called, 0..2000. */
    olderAt?: number
    labels?: Partial<ChatThreadLabels>
    /** Classes for the parts: root, scroller, list, older (the loader on top), jump (the button). */
    ui?: UiOverrides<ChatThreadPart>
  }>(),
  { hasOlder: false, loadOlder: undefined, threshold: 48, olderAt: 160 },
)

const emit = defineEmits<{
  /** It let go of the bottom (false) or stuck to it again (true). */
  (e: "stuck", stuck: boolean): void
}>()

const labels = useLabels<ChatThreadLabels>(
  "chatThread",
  { jumpToLatest: "Jump to latest", loadingOlder: "Loading earlier messages", thread: "Messages" },
  () => props.labels,
)

const scroller = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
const stuck = ref(true)
const loading = ref(false)
watch(stuck, (on) => emit("stuck", on))

const limit = computed(() => Math.min(400, Math.max(0, props.threshold)))
const distance = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight

/* Our own scrolls are not the reader's: a smooth scroll down passes through "not at the bottom" on its way. */
let landing = false
function scrollToBottom(smooth = false) {
  const el = scroller.value
  if (!el) return
  stuck.value = true
  const behavior = smooth && !prefersReducedMotion(el.ownerDocument.defaultView ?? undefined) ? "smooth" : "auto"
  landing = behavior === "smooth"
  el.scrollTo({ top: el.scrollHeight, behavior })
}

/* Following new content glides down a share of the way each frame, so a streamed line eases into view instead of jumping it. */
let glide = 0
function follow() {
  const el = scroller.value
  if (!el) return
  if (prefersReducedMotion(el.ownerDocument.defaultView ?? undefined)) {
    el.scrollTop = el.scrollHeight
    return
  }
  if (glide) return
  const step = () => {
    const at = scroller.value
    if (!at || !stuck.value) {
      glide = 0
      return
    }
    const left = distance(at)
    if (left < 1) {
      glide = 0
      return
    }
    at.scrollTop += Math.max(1, left * 0.22)
    glide = requestAnimationFrame(step)
  }
  glide = requestAnimationFrame(step)
}
onBeforeUnmount(() => cancelAnimationFrame(glide))

let lastTop = 0
function onScroll() {
  const el = scroller.value
  if (!el) return
  const atBottom = distance(el) <= limit.value
  if (glide && el.scrollTop < lastTop) {
    cancelAnimationFrame(glide)
    glide = 0
    stuck.value = atBottom
  } else if (glide) {
    stuck.value = true
  } else if (landing) {
    if (atBottom || el.scrollTop < lastTop) landing = false
  } else {
    stuck.value = atBottom
  }
  lastTop = el.scrollTop
  if (props.hasOlder && props.loadOlder && !loading.value && el.scrollTop <= Math.min(2000, Math.max(0, props.olderAt))) void older()
}

/* Turns added above keep what is on screen in place: the distance from the bottom is what stays. */
async function older() {
  const el = scroller.value
  if (!el || !props.loadOlder) return
  loading.value = true
  const fromBottom = el.scrollHeight - el.scrollTop
  try {
    await props.loadOlder()
  } finally {
    await nextTick()
    if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight - fromBottom
    loading.value = false
  }
}

/* Content grew or shrank (a streamed line, an image loading, a fold opening): follow it down while stuck. */
useResizeObserver(list, () => {
  if (stuck.value && !loading.value) follow()
})
useResizeObserver(scroller, () => {
  const el = scroller.value
  if (el && stuck.value) el.scrollTop = el.scrollHeight
})

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "End" || event.defaultPrevented) return
  const t = event.target as HTMLElement | null
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
  event.preventDefault()
  scrollToBottom(true)
}

onMounted(() => {
  scrollToBottom()
  if (scroller.value) lastTop = scroller.value.scrollTop
})

defineExpose({
  /** Scroll to the newest turn and stick there; `smooth` glides. */
  scrollToBottom,
  /** Whether it follows the bottom. */
  stuck,
})

const ui = useUi<ChatThreadPart>(
  "chatThread",
  () => ({
    root: "relative flex min-h-0 flex-col",
    scroller: "min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    list: "flex flex-col gap-4 px-4 py-4",
    older: "flex justify-center py-1 text-muted",
    jump: "shadow-panel",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" :data-stuck="stuck ? '' : undefined" data-lp-chat-thread data-part="root">
    <div ref="scroller" :class="ui.scroller" tabindex="0" :aria-label="labels.thread" role="region" data-part="scroller" @scroll.passive="onScroll" @keydown="onKeydown">
      <PanelScrollbar />
      <div ref="list" :class="ui.list" role="log" aria-live="polite" :aria-busy="loading ? 'true' : undefined" data-part="list">
        <div v-if="hasOlder && loadOlder" :class="ui.older" data-part="older" :aria-label="loading ? labels.loadingOlder : undefined">
          <LpLoader v-if="loading" variant="dots" size="inline" :label="labels.loadingOlder" />
          <span v-else class="h-5" aria-hidden="true" />
        </div>
        <slot />
      </div>
    </div>
    <Transition
      enter-active-class="transition-[opacity,translate,scale] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
      enter-from-class="translate-y-2 scale-95 opacity-0"
      leave-active-class="transition-[opacity,translate,scale] duration-(--duration-fast) ease-(--ease-emphasized) motion-reduce:transition-none"
      leave-to-class="translate-y-2 scale-95 opacity-0"
    >
      <div v-if="!stuck" class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
        <LpButton
          size="sm"
          variant="soft"
          icon="lucide:arrow-down"
          class="pointer-events-auto"
          :class="ui.jump"
          data-part="jump"
          data-lp-chat-jump
          @click="scrollToBottom(true)"
        >
          {{ labels.jumpToLatest }}
        </LpButton>
      </div>
    </Transition>
  </div>
</template>
