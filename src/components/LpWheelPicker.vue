<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One row of an LpWheelPicker. */
export type WheelOption<T extends string | number = string | number> = T | { value: T; label?: string; disabled?: boolean }

/** The wheel picker's parts, for its `ui` prop, `lpConfig({ ui: { wheelPicker } })` and `[data-part]` CSS. */
export type WheelPickerPart = "root" | "window" | "list" | "option"
</script>

<script setup lang="ts" generic="T extends string | number">
/*
 * A drum of choices turned to the one wanted: an hour, a minute, a count, a
 * country, on a phone above all, where a dropdown's list is a long way from
 * the thumb.
 *
 *   <LpWheelPicker v-model="hour" :options="hours" label="Hour" />
 *   <div class="flex"> <LpWheelPicker …hours /> <LpWheelPicker …minutes /> </div>
 *
 * - The browser's own scrolling turns it (finger, wheel, trackpad), snapping
 *   row by row; the rows curve away like a drum's and fade toward the edges.
 *   `v-model` changes once the drum comes to rest, not on every row it
 *   passes. A press on a row turns the drum to it.
 * - A listbox to the keyboard: ↑ ↓ step, Page Up/Down a screen, Home/End.
 * - A disabled row is passed over: the drum comes to rest on the nearest one
 *   that is not.
 * - Under reduced motion the rows stay flat and turning is instant.
 */
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { clamp } from "../composables/clamp"
import { prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    options: WheelOption<T>[]
    /** The drum's name for a screen reader (a visible label can name it with `aria-labelledby` instead). */
    label?: string
    /** Rows in view; odd, so one sits in the middle. */
    rows?: number
    /** Row height in px. */
    rowHeight?: number
    disabled?: boolean
    /** Class overrides per part: root, window (the frame the chosen row sits in), list (the turning drum), option (one row). */
    ui?: UiOverrides<WheelPickerPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Copy the chosen
     * row, Reset to default, First, Last. False leaves the browser's own menu.
     * Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the drum's. */
    menuItems?: ContextMenuItemDef[]
    /**
     * What the menu's "Reset to default" puts back: one of the options' values.
     * Typed wide, not as the options' own type: a generic prop here confused the
     * template's types.
     */
    defaultValue?: string | number
  }>(),
  { rows: 5, rowHeight: 36, ui: undefined, menu: true },
)

const model = defineModel<T>()
const sound = useSound()
const id = useId()

const rows = computed(() =>
  props.options.map((option) =>
    typeof option === "object" ? { value: option.value, label: option.label ?? String(option.value), disabled: !!option.disabled } : { value: option, label: String(option), disabled: false },
  ),
)
const visible = computed(() => (props.rows % 2 ? props.rows : props.rows + 1))
const pad = computed(() => ((visible.value - 1) / 2) * props.rowHeight)
const selectedIndex = computed(() => rows.value.findIndex((r) => r.value === model.value))

const scroller = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
let frame = 0
let settleTimer = 0
/*
 * The row the drum is being turned to for the model, until it is there or a
 * hand takes the drum. A turn that starts over (keys pressed quickly) ends the
 * one before it, and Firefox says `scrollend` for that one too: the row passing
 * by at that moment is not a choice, and taking it as one undid the last keys.
 */
let heading = -1
const letGo = () => void (heading = -1)

function onScroll() {
  const el = scroller.value
  if (!el) return
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0
      scrollTop.value = el.scrollTop
    })
  }
  // `scrollend` where there is one; a pause in scroll events only where there
  // is not (a finger resting mid-drag would otherwise settle under it).
  if ("onscrollend" in el) return
  window.clearTimeout(settleTimer)
  settleTimer = window.setTimeout(settle, 140)
}

/* The enabled row nearest to `index`, looking both ways. */
function nearestEnabled(index: number): number {
  const list = rows.value
  for (let d = 0; d < list.length; d++) {
    if (list[index - d] && !list[index - d]!.disabled) return index - d
    if (list[index + d] && !list[index + d]!.disabled) return index + d
  }
  return -1
}

function settle(event?: Event | { silent: true }) {
  window.clearTimeout(settleTimer)
  const el = scroller.value
  if (!el) return
  const at = clamp(Math.round(el.scrollTop / props.rowHeight), 0, rows.value.length - 1)
  if (heading >= 0 && heading !== at) return
  heading = -1
  const index = nearestEnabled(at)
  if (index < 0) return
  if (index !== at) turnTo(index)
  const value = rows.value[index]!.value
  if (value !== model.value) {
    model.value = value
    // Not for the value the drum takes as it appears: nobody turned it.
    if (!(event && "silent" in event)) sound.play("tick")
  }
}

function turnTo(index: number, smooth = !prefersReducedMotion()) {
  const el = scroller.value
  if (!el) return
  const top = index * props.rowHeight
  // Already there: nothing scrolls, so nothing would say it has arrived.
  heading = Math.abs(el.scrollTop - top) < 1 ? -1 : index
  el.scrollTo({ top, behavior: smooth ? "smooth" : "instant" })
}

function step(by: number) {
  if (props.disabled || !rows.value.length) return
  const from = selectedIndex.value < 0 ? 0 : selectedIndex.value
  let index = clamp(from + by, 0, rows.value.length - 1)
  // Past a disabled row in the direction of travel, else back to the nearest.
  const dir = Math.sign(by) || 1
  while (rows.value[index]?.disabled && index + dir >= 0 && index + dir < rows.value.length) index += dir
  index = nearestEnabled(index)
  if (index < 0) return
  const value = rows.value[index]!.value
  // Keys tick as the drum does under a finger (the settle that follows finds the value already set).
  if (value !== model.value) sound.play("tick")
  model.value = value
}

function onKeydown(event: KeyboardEvent) {
  const page = visible.value - 1
  const moves: Record<string, number> = {
    ArrowDown: 1,
    ArrowUp: -1,
    PageDown: page,
    PageUp: -page,
    Home: -Infinity,
    End: Infinity,
  }
  if (!(event.key in moves)) return
  event.preventDefault()
  const by = moves[event.key]!
  step(Number.isFinite(by) ? by : by > 0 ? rows.value.length : -rows.value.length)
}

function pickRow(index: number) {
  if (props.disabled || rows.value[index]?.disabled) return
  model.value = rows.value[index]!.value
}

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const list = rows.value
  const first = list.findIndex((r) => !r.disabled)
  let last = list.length - 1
  while (last >= 0 && list[last]!.disabled) last--
  const reset = props.defaultValue as T | undefined
  return [
    m.copyItem(list[selectedIndex.value]?.label ?? ""),
    ...(reset === undefined ? [] : [m.resetItem(() => (model.value = reset), model.value === reset)]),
    { label: l.first, icon: "lucide:arrow-up-to-line", separatorBefore: true, disabled: first < 0 || selectedIndex.value === first, onSelect: () => step(-list.length) },
    { label: l.last, icon: "lucide:arrow-down-to-line", disabled: last < 0 || selectedIndex.value === last, onSelect: () => step(list.length) },
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !props.disabled) ? target : null
  },
  (m) => ({ title: props.label, items: joinMenus(menuFor(m), props.menuItems) }),
)

// The model moved (a key, a press, the app): turn the drum to it.
watch(selectedIndex, async (index) => {
  await nextTick()
  const el = scroller.value
  if (!el || index < 0 || (heading < 0 && Math.round(el.scrollTop / props.rowHeight) === index)) return
  turnTo(index)
})

onMounted(() => {
  const el = scroller.value
  if (!el) return
  el.scrollTop = Math.max(0, selectedIndex.value) * props.rowHeight
  scrollTop.value = el.scrollTop
  el.addEventListener("scrollend", settle)
  // No value yet: the drum shows the first enabled row, so that is the value.
  if (selectedIndex.value < 0) settle({ silent: true })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.clearTimeout(settleTimer)
  scroller.value?.removeEventListener("scrollend", settle)
})

// Reactive, and read in the browser only: a server render and a hydrating client agree, and a change of the setting is followed.
const reducedMotion = usePrefersReducedMotion()
const flat = computed(() => reducedMotion.value)
/* Each row's turn on the drum: how far it is from the middle, in rows. */
function rowStyle(index: number) {
  const offset = (index * props.rowHeight - scrollTop.value) / props.rowHeight
  const distance = Math.abs(offset)
  return {
    height: `${props.rowHeight}px`,
    opacity: String(Math.max(0.18, 1 - distance * 0.26)),
    transform: flat.value ? undefined : `rotateX(${clamp(-offset * 20, -80, 80)}deg) scale(${1 - Math.min(distance, 3) * 0.04})`,
  }
}

const ui = useUi<WheelPickerPart>(
  "wheelPicker",
  () => ({
    root: "relative w-full min-w-16 select-none",
    window: "pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-control border border-line bg-ink/[0.05]",
    list: "lp-scrollbar-none lp-state relative h-full snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-control outline-none [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)] [perspective:600px] focus-visible:ring-2 focus-visible:ring-ring",
    option:
      "flex snap-center items-center justify-center truncate px-3 tabular-nums [backface-visibility:hidden] [transform-style:preserve-3d] transition-colors duration-[var(--duration-fast)]",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" :style="{ height: `${visible * rowHeight}px` }" data-lp-wheel-picker data-part="root" @contextmenu="menuHost.onContextMenu">
    <!-- The window the chosen row sits in. -->
    <div
      :class="ui.window"
      data-part="window"
      :style="{ height: `${rowHeight}px` }"
      aria-hidden="true"
    />
    <div
      ref="scroller"
      role="listbox"
      :tabindex="disabled ? -1 : 0"
      :aria-label="label"
      :aria-disabled="disabled ? 'true' : undefined"
      :aria-activedescendant="selectedIndex >= 0 ? `${id}-${selectedIndex}` : undefined"
      :class="[ui.list, disabled ? 'pointer-events-none opacity-55' : '']"
      data-part="list"
      :style="{ paddingBlock: `${pad}px`, scrollPaddingBlock: `${pad}px` }"
      @scroll.passive="onScroll"
      @wheel.passive="letGo"
      @pointerdown="letGo"
      @keydown="onKeydown"
    >
      <div
        v-for="(row, i) in rows"
        :id="`${id}-${i}`"
        :key="String(row.value)"
        role="option"
        :aria-selected="i === selectedIndex ? 'true' : 'false'"
        :aria-disabled="row.disabled ? 'true' : undefined"
        data-part="option"
        :class="[
          ui.option,
          i === selectedIndex ? 'font-semibold text-ink' : 'text-muted',
          row.disabled ? 'line-through opacity-40' : 'cursor-pointer',
        ]"
        :style="rowStyle(i)"
        @click="pickRow(i)"
      >
        {{ row.label }}
      </div>
    </div>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>
