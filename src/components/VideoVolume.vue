<script setup lang="ts">
/*
 * Sound for LpVideoPlayer, LpVideoTrim and LpPlayerVolume: the mute button and
 * a slider, in one of four ways (`variant`).
 *
 * - `popover`: over the button, moving nothing. It opens under a resting
 *   pointer and with the keyboard's focus, stays on the way to it and while it
 *   is held, and Escape closes it. A finger's first tap opens it, and the
 *   mute button is then inside.
 * - `slide`: beside the button, opening while the pointer or the focus is on
 *   either. Closed on a touch screen, where a phone's own buttons do this.
 * - `row`: always open beside the button.
 * - `button`: mute alone.
 *
 * The wheel turns it over the button and the slider alike (`slide` leaves the
 * wheel to the page unless asked), and with `popover` the up and down arrows
 * on the button do.
 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, type Ref } from "vue"
import { turnVolume, useTurn } from "../composables/usePlayerWheel"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpSlider from "./LpSlider.vue"
import SteadyText from "./SteadyText.vue"
import { ICON_SWAP, OVERLAY_BUTTON, OVERLAY_SLIDER } from "./videoMotion"

const LpPopover = defineAsyncComponent(() => import("./LpPopover.vue"))

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    /** What it turns up and down: a video's media, an audio player. */
    media: {
      muted: Readonly<Ref<boolean>>
      volume: Readonly<Ref<number>>
      setMuted: (muted: boolean) => void
      setVolume: (volume: number) => void
    }
    labels: { mute: string; unmute: string; volume: string }
    variant?: "popover" | "row" | "slide" | "button"
    disabled?: boolean
    /** Over the picture (white on the video) rather than on the page. */
    overlay?: boolean
    /** Classes of the owner's for what is inside: the button, the icon on it, the popup, the per cent and the slider in it. */
    ui?: Partial<Record<"button" | "icon" | "panel" | "value" | "slider", string>>
    iconSize?: number
    /** What the wheel does: the kit's way, nothing, or a handler of the owner's. */
    wheel?: boolean | ((event: WheelEvent) => void)
    /** The button's tip from its name, to say a key with it. */
    tip?: (name: string) => string
  }>(),
  { variant: "slide", iconSize: 16, ui: undefined, wheel: undefined, tip: undefined },
)
defineSlots<{
  /** In place of the speaker. */
  icon?(): unknown
  /** In place of the slider in the popup, whose opening, focus and closing stay the kit's. */
  panel?(props: { close: () => void }): unknown
}>()

const level = computed(() => (props.media.muted.value ? 0 : props.media.volume.value))
const icon = computed(() => (level.value === 0 ? "lucide:volume-x" : level.value < 0.5 ? "lucide:volume-1" : "lucide:volume-2"))
const name = computed(() => (props.media.muted.value ? props.labels.unmute : props.labels.mute))
const kitTurn = useTurn((steps) => turnVolume(props.media, steps * 0.05), () => !props.disabled)
const onWheel = (event: WheelEvent) => (typeof props.wheel === "function" ? props.wheel(event) : (props.wheel ?? props.variant !== "slide") && kitTurn(event))

const { class: rootClass, attrs: rest } = useMergedAttrs("group/volume flex items-center")
const percent = (value: number) => `${Math.round(value)}%`

const root = ref<HTMLElement | null>(null)
const open = ref(false)
/** Once opened, the popup's parts stay ready. */
const wanted = ref(false)
const byTouch = ref(false)
let held = false
let timer: ReturnType<typeof setTimeout> | undefined
const OPEN_AFTER = 90
const CLOSE_AFTER = 260
onBeforeUnmount(() => clearTimeout(timer))

function set(now: boolean, after = 0) {
  clearTimeout(timer)
  if (props.variant !== "popover" || props.disabled) return
  wanted.value = true
  if (after) timer = setTimeout(() => (open.value = now), after)
  else open.value = now
}
const over = (event: PointerEvent) => event.pointerType === "mouse" && set(true, open.value ? 0 : OPEN_AFTER)
const away = (event: PointerEvent) => event.pointerType === "mouse" && !held && set(false, CLOSE_AFTER)
function hold(now: boolean) {
  held = now
  clearTimeout(timer)
}
const focused = (event: FocusEvent) => (event.target as Element).matches(":focus-visible") && !byTouch.value && set(true)
/** Focus that moves into the popup keeps it. */
const blurred = () => !held && !byTouch.value && set(false, CLOSE_AFTER)

const pressed = (event: PointerEvent) => void (byTouch.value = event.pointerType !== "mouse")
function press(event: MouseEvent) {
  if (props.variant === "popover" && byTouch.value && event.detail > 0) return set(!open.value)
  props.media.setMuted(!props.media.muted.value)
}
function onKey(event: KeyboardEvent) {
  const by = ({ ArrowUp: 0.05, ArrowDown: -0.05 } as Record<string, number>)[event.key]
  if (!by || props.variant !== "popover" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  // The slider's own step is finer, for the pointer.
  event.stopPropagation()
  turnVolume(props.media, by)
  set(true)
}
/** A press on the button is the button's to answer, not a press outside. */
const outside = (event: Event) => {
  const target = (event as CustomEvent<{ originalEvent: Event }>).detail?.originalEvent?.target
  if (root.value?.contains(target as Node)) event.preventDefault()
}
const close = () => set(false)
defineExpose({ close })
</script>

<template>
  <div ref="root" :class="rootClass" v-bind="rest" @pointerenter="over" @pointerleave="away" @wheel="onWheel">
    <LpButton
      size="sm"
      variant="ghost"
      square
      :class="mergeClass(overlay && OVERLAY_BUTTON, ui?.button)"
      :data-part="ui && 'button'"
      :disabled="disabled"
      :aria-label="name"
      :title="variant === 'popover' ? undefined : tip?.(name) ?? name"
      :aria-pressed="media.muted.value"
      :aria-expanded="variant === 'popover' ? open : undefined"
      @pointerdown="pressed"
      @focus="focused"
      @blur="blurred"
      @keydown="onKey"
      @click="press"
    >
      <!-- Muting, and the volume crossing a half, hand the icon over instead of swapping it in one frame. -->
      <slot name="icon">
        <Transition v-bind="ICON_SWAP">
          <LpIcon :key="icon" :name="icon" :size="iconSize" :class="ui?.icon" :data-part="ui && 'icon'" />
        </Transition>
      </slot>
    </LpButton>
    <LpPopover
      v-if="variant === 'popover' && wanted"
      v-model:open="open"
      :anchor="root"
      side="top"
      :side-offset="4"
      :panel-class="mergeClass('w-auto min-w-0 p-2', ui?.panel)"
      :aria-label="labels.volume"
      @open-auto-focus.prevent
      @close-auto-focus.prevent
      @interact-outside="outside"
      @pointerenter="over"
      @pointerleave="away"
      @focusin="set(true)"
      @focusout="blurred"
      @wheel="onWheel"
    >
      <slot name="panel" :close="close">
        <div class="flex flex-col items-center gap-2 select-none" @keydown.capture="onKey">
          <SteadyText :class="mergeClass('text-xs font-medium text-ink', ui?.value)" data-part="value" :text="percent(level * 100)" widest="100%" aria-hidden="true" />
          <LpSlider
            orientation="vertical"
            :class="mergeClass('w-10 py-2 any-pointer-coarse:w-12', ui?.slider)"
            data-part="slider"
            :model-value="Math.round(level * 100)"
            :format="percent"
            :wheel="false"
            :menu="false"
            :aria-label="labels.volume"
            @update:model-value="(v: number) => media.setVolume(v / 100)"
            @hold="hold"
          />
        </div>
        <LpButton v-if="byTouch" variant="muted" square class="mx-auto mt-1 size-11 rounded-pill" :aria-label="name" :aria-pressed="media.muted.value" @click="media.setMuted(!media.muted.value)"><LpIcon :name="icon" :size="18" /></LpButton>
      </slot>
    </LpPopover>
    <div
      v-else-if="variant === 'slide' || variant === 'row'"
      :class="
        variant === 'row'
          ? ''
          : 'w-0 overflow-hidden opacity-0 transition-[width,opacity] duration-(--duration-medium) ease-(--ease-emphasized) group-hover/volume:w-20 group-hover/volume:opacity-100 group-focus-within/volume:w-20 group-focus-within/volume:opacity-100 pointer-coarse:hidden motion-reduce:transition-none'
      "
    >
      <LpSlider
        :class="mergeClass('mx-2 w-16', ui?.slider)"
        :data-part="ui && 'slider'"
        :model-value="Math.round(level * 100)"
        :min="0"
        :max="100"
        :step="5"
        :disabled="disabled"
        :wheel="variant === 'slide'"
        :aria-label="labels.volume"
        :ui="overlay ? OVERLAY_SLIDER : undefined"
        @update:model-value="(v: number) => media.setVolume(v / 100)"
      />
    </div>
  </div>
</template>
