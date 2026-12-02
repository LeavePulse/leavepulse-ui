<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One choice on an LpRadialMenu. */
export interface RadialMenuItem {
  id: string
  label: string
  icon?: string
  disabled?: boolean
}

/** The radial menu's parts, for its `ui` prop, `lpConfig({ ui: { radialMenu } })` and `[data-part]` CSS. */
export type RadialMenuPart = "root" | "ring" | "disc" | "item" | "icon" | "initials" | "label" | "trigger" | "triggerIcon"

/** Wording of LpRadialMenu. */
export type RadialMenuLabels = {
  /** The trigger's name while no `label` is given. */
  open: string
}
</script>

<script setup lang="ts">
/*
 * A handful of actions laid out in a ring around the button that opened them:
 * a canvas tool's quick actions, a game's emotes, the "add" button of a board.
 * Every choice is the same short distance away, so the hand learns the
 * direction and stops looking.
 *
 *   <LpRadialMenu :items="actions" @select="(item) => run(item.id)" />
 *
 * - Click the trigger to open the ring, click a choice. Or press and hold the
 *   trigger, move toward a choice and let go on it: one gesture, the way a
 *   marking menu works. Letting go in the middle keeps it open.
 * - The first item sits at `start` degrees (−90 is the top), the rest go
 *   round clockwise; `radius` is the ring's size in px.
 * - A menu to the keyboard and a screen reader: Enter or Space opens it with
 *   the first choice focused, the arrows go round, Enter picks, Escape and a
 *   click outside close it and give the focus back.
 */
import { computed, nextTick, ref, useId, watch } from "vue"
import { nodeWindow } from "../composables/useView"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    items: RadialMenuItem[]
    /** The trigger's accessible name and title. */
    label?: string
    /** The trigger's icon. */
    icon?: string
    /** Distance from the centre to a choice, px. */
    radius?: number
    /** Where the first choice sits, degrees: −90 is straight up. */
    start?: number
    /** How much of the circle the choices share, degrees: 360 for a full ring, 180 for a fan. */
    sweep?: number
    disabled?: boolean
    labels?: Partial<RadialMenuLabels>
    /**
     * Classes for the parts: root, ring (the menu around the trigger), disc
     * (the round backdrop behind the choices), item (a choice), icon (its
     * icon), initials (its two letters when it has no icon), label (the
     * active choice's name), trigger (the button), triggerIcon.
     */
    ui?: UiOverrides<RadialMenuPart>
  }>(),
  { icon: "lucide:plus", radius: 76, start: -90, sweep: 360, disabled: false },
)
const emit = defineEmits<{ (e: "select", item: RadialMenuItem): void }>()
const open = defineModel<boolean>("open", { default: false })

const labels = useLabels<RadialMenuLabels>("radialMenu", { open: "Actions" }, () => props.labels)
const sound = useSound()
const menuId = useId()

const trigger = ref<HTMLButtonElement | null>(null)
const active = ref(-1)

/* A full ring shares the circle out evenly; a fan puts the first and last on its edges. */
const angles = computed(() => {
  const n = props.items.length
  if (!n) return []
  const step = props.sweep >= 360 ? 360 / n : n > 1 ? props.sweep / (n - 1) : 0
  return props.items.map((_, i) => props.start + i * step)
})
const place = (i: number) => {
  const a = (angles.value[i]! * Math.PI) / 180
  return { x: Math.cos(a) * props.radius, y: Math.sin(a) * props.radius }
}

function enabledFrom(from: number, dir: 1 | -1): number {
  const n = props.items.length
  for (let k = 1; k <= n; k++) {
    const i = (((from + dir * k) % n) + n) % n
    if (!props.items[i]!.disabled) return i
  }
  return -1
}

function show(focusFirst: boolean) {
  if (props.disabled || open.value) return
  open.value = true
  sound.play("open")
  active.value = -1
  if (focusFirst) void nextTick(() => focusItem(enabledFrom(-1, 1)))
}
function close(refocus = true) {
  if (!open.value) return
  // Leaving without a pick is heard as the ring closing (after a pick, the pick's tap stands for it).
  sound.play("close")
  open.value = false
  active.value = -1
  if (refocus) trigger.value?.focus()
}
function pick(i: number) {
  const item = props.items[i]
  if (!item || item.disabled) return
  sound.play("tap")
  close()
  emit("select", item)
}

/* Focus follows the active choice at once, so a quick arrow then Enter picks what was reached. */
function focusItem(i: number) {
  // Keys tick past each choice as a drag does.
  if (i >= 0 && i !== active.value) sound.play("tick")
  active.value = i
  if (i < 0) return
  root.value?.querySelector<HTMLElement>(`[data-lp-radial-item][data-index="${i}"]`)?.focus()
}

/* Press, drag toward a choice, release on it. */
let pressX = 0
let pressY = 0
let pressed = false
let travelled = false
let wasOpen = false
function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || props.disabled) return
  pressX = event.clientX
  pressY = event.clientY
  pressed = true
  travelled = false
  wasOpen = open.value
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  if (!wasOpen) show(false)
}
function onPointermove(event: PointerEvent) {
  if (!pressed || !open.value) return
  const dx = event.clientX - pressX
  const dy = event.clientY - pressY
  if (Math.hypot(dx, dy) < props.radius * 0.35) {
    if (travelled) active.value = -1
    return
  }
  travelled = true
  // The choice whose direction is nearest the pointer's.
  const a = (Math.atan2(dy, dx) * 180) / Math.PI
  let best = -1
  let bestGap = Infinity
  angles.value.forEach((angle, i) => {
    if (props.items[i]!.disabled) return
    const gap = Math.abs(((a - angle + 540) % 360) - 180)
    if (gap < bestGap) [best, bestGap] = [i, gap]
  })
  if (best !== active.value) {
    active.value = best
    if (best >= 0) sound.play("tick")
  }
}
function onPointerup() {
  if (!pressed) return
  pressed = false
  if (travelled && active.value >= 0) pick(active.value)
  else if (wasOpen && !travelled) close()
  // Otherwise (a plain click, or let go back in the middle) the ring stays open for a click.
}
function onClick(event: MouseEvent) {
  // The keyboard's Enter or Space (detail 0) opens it with the first choice focused; a pointer was handled above.
  if (event.detail === 0) open.value ? close() : show(true)
}

/* Opened by a pointer, focus stays on the trigger: its keys still reach the ring. */
function onTriggerKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (["Escape", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) onMenuKeydown(event)
}

function onMenuKeydown(event: KeyboardEvent) {
  const key = event.key
  if (key === "Escape") close()
  else if (key === "ArrowRight" || key === "ArrowDown") focusItem(enabledFrom(active.value, 1))
  else if (key === "ArrowLeft" || key === "ArrowUp") focusItem(enabledFrom(active.value, -1))
  else if (key === "Home") focusItem(enabledFrom(-1, 1))
  else if (key === "End") focusItem(enabledFrom(0, -1))
  else if (key === "Tab") close(false)
  else return
  if (key !== "Tab") event.preventDefault()
}

/* A click anywhere else closes it. */
const root = ref<HTMLElement | null>(null)
watch(open, (now, _, onCleanup) => {
  if (!now || !root.value) return
  const doc = nodeWindow(root.value).document
  const away = (event: PointerEvent) => {
    if (!root.value?.contains(event.target as Node)) close(false)
  }
  doc.addEventListener("pointerdown", away, true)
  onCleanup(() => doc.removeEventListener("pointerdown", away, true))
})

const ui = useUi<RadialMenuPart>(
  "radialMenu",
  () => ({
    root: "relative inline-grid place-items-center",
    ring: "pointer-events-none absolute left-1/2 top-1/2 z-20 size-0",
    disc: "absolute rounded-full border border-line bg-surface-raised/70 shadow-panel backdrop-blur-sm transition-[scale,opacity] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    item: "pointer-events-auto absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border shadow-md outline-none transition-[transform,opacity,background-color,color,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface motion-reduce:transition-none",
    icon: "",
    initials: "text-xs font-semibold",
    label: "pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-control bg-ink px-2 py-0.5 text-xs font-medium text-ink-inverse",
    trigger:
      "relative z-30 grid size-12 touch-none select-none place-items-center rounded-full bg-brand text-ink-inverse shadow-panel outline-none transition-[scale,rotate,opacity] duration-[var(--duration-medium)] ease-[var(--ease-settle)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-95 disabled:opacity-50 motion-reduce:transition-none",
    triggerIcon: "",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root" v-bind="rest" :class="rootClass" data-lp-radial-menu data-part="root" :data-state="open ? 'open' : 'closed'">
    <!-- The ring: each choice flies out from the centre to its place. -->
    <div
      :id="menuId"
      role="menu"
      :aria-label="label ?? labels.open"
      :class="[ui.ring, open ? 'visible' : 'invisible transition-[visibility] duration-[var(--duration-medium)] motion-reduce:transition-none']"
      data-part="ring"
      @keydown="onMenuKeydown"
    >
      <span
        :class="[ui.disc, open ? 'scale-100 opacity-100' : 'scale-50 opacity-0']"
        data-part="disc"
        :style="{ width: `${radius * 2 + 56}px`, height: `${radius * 2 + 56}px`, left: `${-radius - 28}px`, top: `${-radius - 28}px` }"
        aria-hidden="true"
      />
      <button
        v-for="(item, i) in items"
        :key="item.id"
        type="button"
        role="menuitem"
        :tabindex="active === i ? 0 : -1"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :title="item.label"
        :aria-label="item.label"
        data-part="item"
        :class="[
          ui.item,
          active === i
            ? 'scale-110 border-brand bg-brand text-ink-inverse'
            : item.disabled
              ? 'cursor-not-allowed border-line bg-surface-raised text-ink opacity-40'
              : 'border-line bg-surface-raised text-ink hover:bg-brand-soft hover:text-brand',
        ]"
        :style="{
          transform: open ? `translate(${place(i).x}px, ${place(i).y}px)` : 'translate(0, 0) scale(0.4)',
          opacity: open ? undefined : 0,
          transitionDelay: open ? `${i * 18}ms` : '0ms',
        }"
        :data-active="active === i ? '' : undefined"
        :data-index="i"
        data-lp-radial-item
        @click="pick(i)"
        @pointerenter="!item.disabled && (active = i)"
      >
        <slot name="item" :item="item" :active="active === i">
          <LpIcon v-if="item.icon" :name="item.icon" :size="18" :class="ui.icon || undefined" data-part="icon" />
          <span v-else :class="ui.initials" data-part="initials">{{ item.label.slice(0, 2) }}</span>
        </slot>
      </button>
      <!-- The name of the choice under the pointer or the focus, in the middle of the ring. -->
      <span
        v-if="open && active >= 0"
        :class="ui.label"
        data-part="label"
        :style="{ top: `${radius + 36}px` }"
        aria-hidden="true"
      >{{ items[active]?.label }}</span>
    </div>
    <button
      ref="trigger"
      type="button"
      :disabled="disabled"
      :aria-label="label ?? labels.open"
      :title="label ?? labels.open"
      aria-haspopup="menu"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="menuId"
      :class="[ui.trigger, open ? 'rotate-45' : '']"
      data-part="trigger"
      data-lp-radial-trigger
      @pointerdown="onPointerdown"
      @pointermove="onPointermove"
      @pointerup="onPointerup"
      @pointercancel="pressed = false"
      @click="onClick"
      @keydown="onTriggerKeydown"
    >
      <slot name="trigger" :open="open">
        <LpIcon :name="icon" :size="20" :class="ui.triggerIcon || undefined" data-part="triggerIcon" />
      </slot>
    </button>
  </div>
</template>
