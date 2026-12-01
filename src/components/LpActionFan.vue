<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/**
 * One action in an LpActionFan. Shaped like a context-menu item
 * (ContextMenuItemDef), so the same list can also feed the host's right-click menu.
 */
export interface ActionFanItem {
  /** Stable key; the label is used when omitted. */
  id?: string
  /** The action's name: the button's accessible name and its tip. */
  label: string
  /** iconify name, e.g. "lucide:play". */
  icon: string
  onSelect?: () => void
  disabled?: boolean
  /** A destructive action (stop, delete): its button lights in the danger tone. */
  danger?: boolean
}

/** The fan's parts, for its `ui` prop, `lpConfig({ ui: { actionFan } })` and `[data-part]` CSS. */
export type ActionFanPart = "root" | "slot" | "action" | "icon" | "tip"

/** Corner of the host the fan lives in. */
export type ActionFanCorner = "top-right" | "top-left" | "bottom-right" | "bottom-left"

/** Wording of LpActionFan. */
export type ActionFanLabels = {
  /** Accessible name of the group of buttons. */
  group: string
}
</script>

<script setup lang="ts">
/*
 * A card's own actions, tucked into one of its corners until they are wanted:
 * a node's start / stop / console / settings, a card's share and edit.
 *
 *   <div class="relative rounded-card ...">
 *     ...
 *     <LpActionFan :actions="[{ label: 'Start', icon: 'lucide:play', onSelect: start }]" />
 *   </div>
 *
 * - At rest the round buttons sit shrunk to nothing inside the host's corner.
 *   When the pointer enters the host, or focus does, each travels out along an
 *   arc concentric with the host's corner radius (arc radius = corner radius +
 *   `offset`), growing from scale 0 to full size, `travel` px each.
 * - Every button rides its own spring (`bounce`, 20 by default: a little give,
 *   settled in about 300ms). The stagger is a delay on each button's target,
 *   `stagger` ms apart; closing runs in reverse, the last out first back.
 * - The host is the fan's parent element (it must be `position: relative`), or
 *   the nearest ancestor matching `host` when that is a selector.
 * - To the keyboard: one Tab stop. Focus entering the host (or the fan) opens
 *   it; ← → (↑ ↓) walk the buttons, Home / End jump, Enter or Space runs one,
 *   Escape closes the fan and returns focus to the host.
 * - Under reduced motion the buttons appear in place, without travel.
 */
import { computed, effectScope, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import { nodeWindow, isHTMLElement } from "../composables/realm"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { useSpring, type Spring } from "../composables/useSpring"
import { useSound } from "../sound/useSound"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    /** The buttons, first to come out first. */
    actions: ActionFanItem[]
    /** Which corner of the host the fan lives in. */
    corner?: ActionFanCorner
    /**
     * A selector for the host, matched from the fan up (`closest`), for when the
     * element that should open the fan is an ancestor further out than the
     * fan's parent (a canvas node's wrapper). The parent when omitted or unmatched.
     */
    host?: string
    /** The host's corner radius, px. Read from the parent's style when omitted. */
    radius?: number
    /** How far the arc runs outside the corner's own curve, px 0..120. */
    offset?: number
    /** Button diameter, px 24..56. */
    size?: number
    /** Space between neighbouring buttons along the arc, px 0..40. */
    gap?: number
    /** How far each button travels out of the corner, px 0..120. */
    travel?: number
    /** Spring feel 0..100: how much each button rings past its place. */
    bounce?: number
    /** Delay between one button setting off and the next, ms 0..200. */
    stagger?: number
    /** Never open (the buttons stay tucked away and out of the Tab order). */
    disabled?: boolean
    /**
     * Hold the fan out (true) or shut (false). Left unset, it follows hover and
     * focus; `v-model:open` follows them too and lets the app read or set it.
     */
    open?: boolean
    labels?: Partial<ActionFanLabels>
    /**
     * Classes for the parts: root (the zero-size anchor in the corner), slot
     * (what carries a button along the arc), action (a round button), icon,
     * tip (the pointed button's name).
     */
    ui?: UiOverrides<ActionFanPart>
  }>(),
  { corner: "top-right", offset: 40, size: 36, gap: 12, travel: 55, bounce: 20, stagger: 50, disabled: false, open: undefined },
)
const emit = defineEmits<{ (e: "select", item: ActionFanItem): void; (e: "update:open", open: boolean): void }>()

/* What hover and focus ask for; a given `open` wins over it. */
const wanted = ref(false)
const open = computed(() => !props.disabled && (props.open ?? wanted.value))

const labels = useLabels<ActionFanLabels>("actionFan", { group: "Actions" }, () => props.labels)
const sound = useSound()
const reduced = usePrefersReducedMotion()

const root = ref<HTMLElement | null>(null)
const hostEl = ref<HTMLElement | null>(null)

/* ---- geometry ---- */

const signs = computed(() => ({
  hx: props.corner.endsWith("right") ? 1 : -1,
  vy: props.corner.startsWith("top") ? -1 : 1,
}))
const measured = ref(12)
const cornerRadius = computed(() => props.radius ?? measured.value)
const arc = computed(() => cornerRadius.value + props.offset)

function measure() {
  const el = root.value?.parentElement
  if (!el || props.radius !== undefined) return
  const style = nodeWindow(el).getComputedStyle(el)
  const key = (
    {
      "top-right": "borderTopRightRadius",
      "top-left": "borderTopLeftRadius",
      "bottom-right": "borderBottomRightRadius",
      "bottom-left": "borderBottomLeftRadius",
    } as const
  )[props.corner]
  const value = Number.parseFloat(style[key])
  if (Number.isFinite(value)) measured.value = Math.min(value, el.offsetWidth / 2, el.offsetHeight / 2)
}

/* Each button's direction from the corner's centre: shared out along the arc round the diagonal. */
const angles = computed(() => {
  const n = props.actions.length
  const { hx, vy } = signs.value
  const centre = Math.atan2(vy, hx)
  const step = (props.size + props.gap) / Math.max(1, arc.value)
  const turn = -hx * vy // first button on the vertical side of the corner
  return props.actions.map((_, i) => centre + (i - (n - 1) / 2) * step * turn)
})

/* ---- springs: one per button ---- */

const scope = effectScope(true)
const springs = shallowRef<Spring[]>([])
watch(
  () => props.actions.length,
  (n) => {
    if (springs.value.length >= n) return
    const more = scope.run(() =>
      Array.from({ length: n - springs.value.length }, () =>
        useSpring(open.value ? 1 : 0, () => ({ bounce: props.bounce }), () => (root.value ? nodeWindow(root.value) : undefined)),
      ),
    )!
    springs.value = [...springs.value, ...more]
  },
  { immediate: true },
)
onBeforeUnmount(() => scope.stop())

const progress = (i: number) => springs.value[i]?.value.value ?? 0

function place(i: number) {
  const p = progress(i)
  const { hx, vy } = signs.value
  const r = cornerRadius.value
  const cx = -hx * r
  const cy = -vy * r
  const from = arc.value - props.travel
  const d = from + (arc.value - from) * p
  const a = angles.value[i] ?? 0
  const scale = Math.max(0, p)
  return {
    transform: `translate(${cx + Math.cos(a) * d}px, ${cy + Math.sin(a) * d}px) translate(-50%, -50%) scale(${scale})`,
    opacity: String(Math.min(1, Math.max(0, p * 3))),
    width: `${props.size}px`,
    height: `${props.size}px`,
  }
}

/* The pointed or focused button's name, just outside it. */
function tipPlace(i: number) {
  const { hx, vy } = signs.value
  const r = cornerRadius.value
  const a = angles.value[i] ?? 0
  const d = arc.value + props.size / 2 + 14
  return { transform: `translate(${-hx * r + Math.cos(a) * d}px, ${-vy * r + Math.sin(a) * d}px) translate(-50%, -50%)` }
}

let timers: ReturnType<typeof setTimeout>[] = []
function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}
watch(open, (now) => {
  clearTimers()
  if (now) measure()
  const n = springs.value.length
  springs.value.forEach((spring, i) => {
    const order = now ? i : n - 1 - i
    const delay = reduced.value ? 0 : order * props.stagger
    const go = () => void spring.to(now ? 1 : 0)
    if (delay <= 0) go()
    else timers.push(setTimeout(go, delay))
  })
})
onBeforeUnmount(clearTimers)

/* ---- the host: hover and focus open it ---- */

let hovered = false
let focused = false
/* Escape shuts the fan while the pointer or focus is still in the host; leaving (or focusing a button) lifts that. */
let dismissed = false
let leaveTimer: ReturnType<typeof setTimeout> | undefined

function sync() {
  const next = !props.disabled && !dismissed && (hovered || focused)
  if (next === wanted.value) return
  wanted.value = next
  emit("update:open", next)
}

function onEnter() {
  clearTimeout(leaveTimer)
  hovered = true
  sync()
}
function onLeave() {
  // A short grace: the buttons sit just outside the host, across a gap the pointer has to cross.
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => {
    hovered = false
    if (!focused) dismissed = false
    sync()
  }, 140)
}
function onFocusin(event: FocusEvent) {
  focused = true
  if (root.value?.contains(event.target as Node)) dismissed = false
  sync()
}
function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && hostEl.value?.contains(next)) return
  focused = false
  if (!hovered) dismissed = false
  sync()
}
function onHostKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape" || !open.value || event.defaultPrevented) return
  event.preventDefault()
  event.stopPropagation()
  dismiss()
}

function dismiss() {
  dismissed = true
  sync()
  const host = hostEl.value
  if (!host) return
  if (root.value?.contains(host.ownerDocument.activeElement)) {
    // The host takes the focus back, made focusable for it if it was not.
    if (host.tabIndex < 0 && !host.hasAttribute("tabindex")) host.setAttribute("tabindex", "-1")
    host.focus({ preventScroll: true })
  }
}

function attach(host: HTMLElement | null, previous: HTMLElement | null) {
  if (previous) {
    previous.removeEventListener("pointerenter", onEnter)
    previous.removeEventListener("pointerleave", onLeave)
    previous.removeEventListener("focusin", onFocusin)
    previous.removeEventListener("focusout", onFocusout)
    previous.removeEventListener("keydown", onHostKeydown)
  }
  if (!host) return
  host.addEventListener("pointerenter", onEnter)
  host.addEventListener("pointerleave", onLeave)
  host.addEventListener("focusin", onFocusin)
  host.addEventListener("focusout", onFocusout)
  host.addEventListener("keydown", onHostKeydown)
  if (host.matches(":hover")) hovered = true
  if (host.contains(host.ownerDocument.activeElement)) focused = true
  sync()
}

function findHost(): HTMLElement | null {
  const el = root.value
  if (!el) return null
  const match = props.host ? el.parentElement?.closest(props.host) : null
  return isHTMLElement(match) ? match : el.parentElement
}

onMounted(() => {
  measure()
  hostEl.value = findHost()
  watch(hostEl, (host, previous) => attach(host, previous ?? null), { immediate: true })
  watch(() => props.host, () => (hostEl.value = findHost()))
})
onBeforeUnmount(() => {
  clearTimeout(leaveTimer)
  attach(null, hostEl.value)
})
watch(() => props.disabled, sync)

/* ---- the buttons: one Tab stop, arrows inside ---- */

const active = ref(-1)
const pointed = ref(-1)
const tabStop = computed(() => {
  if (active.value >= 0 && !props.actions[active.value]?.disabled) return active.value
  return props.actions.findIndex((a) => !a.disabled)
})

function enabledFrom(from: number, dir: 1 | -1): number {
  const n = props.actions.length
  for (let k = 1; k <= n; k++) {
    const i = (((from + dir * k) % n) + n) % n
    if (!props.actions[i]!.disabled) return i
  }
  return -1
}
function focusAt(i: number) {
  if (i < 0) return
  active.value = i
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-part="action"][data-index="${i}"]`)?.focus())
}
function onKeydown(event: KeyboardEvent) {
  const key = event.key
  const from = active.value >= 0 ? active.value : tabStop.value
  if (key === "ArrowRight" || key === "ArrowDown") focusAt(enabledFrom(from, 1))
  else if (key === "ArrowLeft" || key === "ArrowUp") focusAt(enabledFrom(from, -1))
  else if (key === "Home") focusAt(enabledFrom(-1, 1))
  else if (key === "End") focusAt(enabledFrom(0, -1))
  else if (key === "Escape") dismiss()
  else return
  event.preventDefault()
  // A canvas node moves on the arrows and a dialog closes on Escape: these were the fan's.
  event.stopPropagation()
}

function run(i: number) {
  const item = props.actions[i]
  if (!item || item.disabled) return
  sound.play("tap")
  item.onSelect?.()
  emit("select", item)
}

const keyOf = (item: ActionFanItem, i: number) => item.id ?? `${item.label}-${i}`
const named = computed(() => (pointed.value >= 0 ? pointed.value : -1))

const ui = useUi<ActionFanPart>(
  "actionFan",
  () => ({
    root: "pointer-events-none absolute z-20 size-0",
    slot: "absolute left-0 top-0 block will-change-transform",
    action:
      "nodrag nopan lp-press grid size-full place-items-center rounded-full border shadow-panel outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-90",
    icon: "",
    tip: "pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-control bg-ink px-2 py-0.5 text-xs font-medium text-ink-inverse shadow-panel",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  mergeClass(
    ui.value.root,
    props.corner.startsWith("top") ? "top-0" : "bottom-0",
    props.corner.endsWith("right") ? "right-0" : "left-0",
  ),
)
</script>

<template>
  <div
    v-if="actions.length"
    ref="root"
    v-bind="rest"
    :class="rootClass"
    role="group"
    :aria-label="labels.group"
    :data-state="open ? 'open' : 'closed'"
    :data-corner="corner"
    data-lp-action-fan
    data-part="root"
    @keydown="onKeydown"
  >
    <span
      v-for="(item, i) in actions"
      :key="keyOf(item, i)"
      :class="[ui.slot, open ? 'pointer-events-auto' : 'pointer-events-none']"
      :style="place(i)"
      data-part="slot"
    >
      <button
        type="button"
        :tabindex="!disabled && i === tabStop ? 0 : -1"
        :aria-label="item.label"
        :title="item.label"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :data-index="i"
        data-part="action"
        :class="[
          ui.action,
          item.disabled
            ? 'cursor-not-allowed border-line bg-surface-raised text-muted opacity-50'
            : item.danger
              ? 'border-line bg-surface-raised text-ink hover:border-danger/40 hover:bg-danger-soft hover:text-danger focus-visible:text-danger'
              : 'border-line bg-surface-raised text-ink hover:border-brand/40 hover:bg-brand-soft hover:text-brand focus-visible:text-brand',
        ]"
        @click="run(i)"
        @focus="active = i; pointed = i"
        @blur="pointed === i && (pointed = -1)"
        @pointerenter="pointed = i"
        @pointerleave="pointed === i && (pointed = -1)"
      >
        <LpIcon :name="item.icon" :size="Math.round(size * 0.44)" :class="ui.icon || undefined" data-part="icon" />
      </button>
    </span>
    <!-- The pointed or focused button's name, outside the arc. -->
    <span
      v-if="open && named >= 0 && actions[named]"
      :class="ui.tip"
      :style="tipPlace(named)"
      aria-hidden="true"
      data-part="tip"
    >{{ actions[named]!.label }}</span>
  </div>
</template>
