<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The pull-to-refresh's parts, for its `ui` prop, `lpConfig({ ui: { pullToRefresh } })` and `[data-part]` CSS. */
export type PullToRefreshPart = "root" | "indicator" | "badge" | "icon" | "button" | "scroller"

/** Wording of LpPullToRefresh. */
export type PullToRefreshLabels = {
  pull: string
  release: string
  refreshing: string
  /** A button for the pointer and the keyboard, which cannot pull. */
  refresh: string
  /** Said when a refresh ends. */
  done: string
  failed: string
}
</script>

<script setup lang="ts">
/*
 * Pull a list down from its top to load what is new: a feed, an inbox, a
 * list of servers, on a phone above all.
 *
 *   <LpPullToRefresh :refresh="reload" class="h-full">…the list…</LpPullToRefresh>
 *
 * - It scrolls its own content. A finger pulling down while the
 *   list is at its top draws the indicator down with growing resistance; let
 *   go past `threshold` and `refresh()` runs with a spinner, then the list
 *   settles back. Short of it, it springs back with nothing done.
 * - A mouse does not pull; `button` (on by default on a fine pointer) puts a
 *   small refresh button at the top instead, which the keyboard reaches too.
 * - The page's own pull-to-reload is held off inside it, so one pull is one
 *   refresh. The outcome is announced; a failure is the app's to show.
 */
import LpButton from "./LpButton.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMediaQuery } from "../composables/useMediaQuery"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import { forwardContextMenu } from "../composables/menuRoot"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"

const props = withDefaults(
  defineProps<{
    refresh: () => unknown | Promise<unknown>
    /** How far to pull, px, before letting go refreshes. */
    threshold?: number
    disabled?: boolean
    /** A refresh button at the top for a mouse and the keyboard: `auto` where the pointer is fine. */
    button?: boolean | "auto"
    labels?: Partial<PullToRefreshLabels>
    /**
     * Classes per part: root, indicator (the strip that rides down with the
     * pull), badge (its round chip), icon (the arrow or spinner in it), button
     * (the refresh button for pointer and keyboard), scroller (the content's
     * scrolling box).
     */
    ui?: UiOverrides<PullToRefreshPart>
  }>(),
  { threshold: 72, button: "auto" },
)

const labels = useLabels<PullToRefreshLabels>(
  "pullToRefresh",
  { pull: "Pull to refresh", release: "Release to refresh", refreshing: "Refreshing…", refresh: "Refresh", done: "Refreshed", failed: "Couldn't refresh" },
  () => props.labels,
)
const sound = useSound()
const fine = useMediaQuery("(hover: hover) and (pointer: fine)")
const showButton = computed(() => props.button === true || (props.button === "auto" && fine.value))

const scroller = ref<HTMLElement | null>(null)
const pull = ref(0)
const pulling = ref(false)
const busy = ref(false)
const status = useAnnounce()
const armed = computed(() => pull.value >= props.threshold)

/*
 * Touch events, not pointer events: the browser takes a vertical swipe for its
 * own scrolling and cancels the pointer, so only a non-passive touchmove can
 * hold the list still at its top and draw the pull instead.
 */
let startY = 0
let tracking = false
function onTouchstart(event: TouchEvent) {
  if (props.disabled || busy.value || event.touches.length !== 1) return
  if ((scroller.value?.scrollTop ?? 0) > 0) return
  startY = event.touches[0]!.clientY
  tracking = true
}
function onTouchmove(event: TouchEvent) {
  if (!tracking) return
  const raw = event.touches[0]!.clientY - startY
  if (raw <= 0 || (scroller.value?.scrollTop ?? 0) > 0) {
    // Going up, or the list moved: it is a scroll after all.
    if (pulling.value) pull.value = 0
    pulling.value = false
    return
  }
  event.preventDefault()
  // Rubber band: the further it goes, the harder it pulls back.
  pull.value = props.threshold * 1.6 * (1 - Math.exp(-raw / (props.threshold * 1.6)))
  pulling.value = true
}
async function onTouchend() {
  if (!tracking) return
  tracking = false
  pulling.value = false
  if (armed.value) await run()
  else pull.value = 0
}
onMounted(() => scroller.value?.addEventListener("touchmove", onTouchmove, { passive: false }))
onBeforeUnmount(() => scroller.value?.removeEventListener("touchmove", onTouchmove))

const menu = computed<ContextMenuItemDef[]>(() => [{ label: labels.value.refresh, icon: "lucide:refresh-cw", disabled: props.disabled || busy.value, onSelect: () => void run() }])

async function run() {
  if (busy.value) return
  busy.value = true
  pull.value = props.threshold * 0.75
  status.say(labels.value.refreshing)
  try {
    await props.refresh()
    // Done in place, as a save or a copy: not the reaction's pop.
    sound.play("done")
    status.say(labels.value.done)
  } catch {
    sound.play("error")
    // The app shows its own error; here a failed pull is said, not thrown on (the touch path awaited it unhandled).
    status.say(labels.value.failed)
  } finally {
    busy.value = false
    pull.value = 0
  }
}

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
const keep = ref<HTMLElement | null>(null)
useFocusKeeper(keep)
const ui = useUi<PullToRefreshPart>(
  "pullToRefresh",
  () => ({
    root: "relative flex min-h-0 flex-col overflow-hidden",
    indicator: "pointer-events-none absolute inset-x-0 top-0 z-[1] flex justify-center",
    badge: "grid size-9 place-items-center rounded-full border border-line bg-surface-raised text-muted shadow-md",
    icon: "",
    button: "absolute end-2 top-2 z-[2] rounded-full text-muted hover:text-ink aria-busy:cursor-progress",
    scroller: "min-h-0 flex-1 overflow-y-auto overscroll-y-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="keep" v-bind="rest" :class="rootClass" data-lp-pull-to-refresh data-part="root" :data-state="busy ? 'refreshing' : armed ? 'armed' : pulling ? 'pulling' : 'idle'" @contextmenu="forwardContextMenu">
    <!-- The menu inside the root, so the component stays one element (a Transition, v-show and $el work on it). -->
    <LpContextMenu :items="menu">
    <div class="contents">
    <!-- The indicator rides down with the pull and turns as it nears the threshold. -->
    <div
      :style="{ transform: `translateY(${pull - 40}px)`, opacity: Math.min(1, pull / (threshold * 0.6)) }"
      :class="[ui.indicator, pulling ? '' : 'transition-[transform,opacity] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none']"
      aria-hidden="true"
      data-part="indicator"
    >
      <span :class="ui.badge" data-part="badge">
        <LpLoader v-if="busy" size="inline" :delay="0" :class="['text-[18px] text-brand', ui.icon]" data-part="icon" />
        <LpIcon
          v-else
          name="lucide:arrow-down"
          :size="17"
          :class="['transition-[rotate,color] duration-[var(--duration-fast)]', ui.icon, armed ? 'rotate-180 text-brand' : '']"
          data-part="icon"
          :style="armed ? undefined : { rotate: `${Math.min(1, pull / threshold) * 150}deg` }"
        />
      </span>
    </div>
    <!-- An overlay, so it fades rather than folds when `button` is switched. -->
    <Transition
      enter-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
    <LpButton
      v-if="showButton"
      variant="ghost" size="xs" square
      :class="ui.button"
      data-part="button"
      :aria-label="labels.refresh"
      :disabled="disabled"
      :aria-disabled="busy ? 'true' : undefined"
      :aria-busy="busy ? 'true' : undefined"
      data-lp-refresh-button
      @click="!busy && run()"
    >
      <LpIcon name="lucide:refresh-cw" :size="14" :class="busy ? 'animate-spin motion-reduce:animate-none' : ''" />
    </LpButton>
    </Transition>
    <div
      ref="scroller"
      tabindex="0"
      data-part="scroller"
      :class="[ui.scroller, pulling ? '' : 'transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none']"
      :style="{ transform: pull ? `translateY(${pull}px)` : undefined }"
      @touchstart.passive="onTouchstart"
      @touchend="onTouchend"
      @touchcancel="onTouchend"
    >
      <slot />
    </div>
    <LpLiveRegion :text="status.text" />
      </div>
    </LpContextMenu>
  </div>
</template>
