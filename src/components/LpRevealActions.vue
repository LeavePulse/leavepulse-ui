<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/**
 * Where the actions come out. `auto`: from whichever edge the pointer came in
 * by; `auto-x` only the left or right one, `auto-y` only the top or bottom.
 * `start` and `end` follow the reading direction.
 */
export type RevealActionsSide = "auto" | "auto-x" | "auto-y" | "start" | "end" | "top" | "bottom"

/** `slide`: the content moves aside, cut off by the frame. `squeeze`: it shrinks away from them, still whole. */
export type RevealActionsMode = "slide" | "squeeze"

/** The reveal actions' parts, for their `ui` prop, `lpConfig({ ui: { revealActions } })` and `[data-part]` CSS. */
export type RevealActionsPart = "root" | "content" | "strip" | "action" | "icon" | "label"

/** Wording of LpRevealActions. */
export type RevealActionsLabels = {
  /** Accessible name of the group of buttons. */
  group: string
}
</script>

<script setup lang="ts">
/*
 * A picture (or any block) with its quick actions underneath: pointed at, the
 * content moves aside inside its own frame and the actions are there in the
 * strip it uncovered, on the side the pointer came in from.
 *
 *   <LpRevealActions :actions="[{ label: 'Download', icon: 'lucide:download', onSelect: save }]" class="aspect-video w-80">
 *     <img :src="shot" alt="" class="size-full object-cover" />
 *   </LpRevealActions>
 *
 * - `mode="slide"` moves the content over by the strip's width, the frame
 *   cutting it off; `squeeze` shrinks it from the far edge so all of it stays
 *   in view.
 * - `side` picks the edge, `auto` (the default) the one the pointer entered
 *   by. `trigger="press"` opens it on a click instead of on hover, from the
 *   edge nearest the click; a click outside closes it.
 * - The move is one spring: under the spring look it rings a little
 *   (`bounce`), under the default look it lands without, under a stepped look
 *   it is there at once, as under reduced motion. The buttons come in one
 *   after another, `stagger` ms apart, and leave in reverse.
 * - Touch: a swipe pulls the content aside under the finger; let go past half
 *   (or flick) and it stays open, else it slides back.
 * - Keyboard: the frame is one Tab stop. Focus opens it, Enter or an arrow
 *   steps into the actions, the arrows walk them, Escape closes and gives the
 *   focus back to the frame.
 * - Right-click lists the same actions (`menuTitle` heads the menu).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { clamp } from "../composables/clamp"
import { prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { useGesture } from "../composables/useGesture"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useSpring } from "../composables/useSpring"
import { useLook } from "../looks/look"
import { useSound } from "../sound/useSound"
import LpContextMenu from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"
import type { ActionFanItem } from "./LpActionFan.vue"

const props = withDefaults(
  defineProps<{
    /** The buttons, top (or start) first; the first comes in first. */
    actions: ActionFanItem[]
    side?: RevealActionsSide
    mode?: RevealActionsMode
    /** `hover`: pointing opens it. `press`: a click does, and a click outside closes it. */
    trigger?: "hover" | "press"
    /**
     * How the actions look in the strip. `tiles`: rounded tiles sharing the
     * strip out evenly, an icon over the name. `buttons`: round icon buttons in
     * a row down its middle, the name in a tip.
     */
    variant?: "tiles" | "buttons"
    /** How deep the strip is, px 48..160: its width at a side, its height at the top or bottom. 88 for tiles, 56 for buttons. */
    thickness?: number
    /** `tiles`: the name under the icon; off, it is only in the tip. */
    showLabels?: boolean
    /** Spring look only, 0..100: how much the content rings past its place. */
    bounce?: number
    /** Delay between one button coming in and the next, ms 0..200. */
    stagger?: number
    /** Heads the right-click menu: what the actions act on. */
    menuTitle?: string
    /** Never open; no right-click menu either. */
    disabled?: boolean
    /** Hold it open (true) or shut (false); `v-model:open` follows the pointer and focus too. */
    open?: boolean
    labels?: Partial<RevealActionsLabels>
    /**
     * Classes per part: root (the frame), content (the slot's box that moves
     * aside), strip (the uncovered band holding the actions), action (a tile or
     * round button), icon, label.
     */
    ui?: UiOverrides<RevealActionsPart>
  }>(),
  { side: "auto", mode: "slide", trigger: "hover", variant: "tiles", thickness: undefined, showLabels: true, bounce: 30, stagger: 40, disabled: false, open: undefined },
)
const emit = defineEmits<{ (e: "select", item: ActionFanItem): void; (e: "update:open", open: boolean): void }>()

type Edge = "left" | "right" | "top" | "bottom"

const labels = useLabels<RevealActionsLabels>("revealActions", { group: "Actions" }, () => props.labels)
const sound = useSound()
const look = useLook()
const root = ref<HTMLElement | null>(null)
const view = () => (root.value ? nodeWindow(root.value) : undefined)

/* What the pointer, focus or a press ask for; a given `open` wins. */
const wanted = ref(false)
const open = computed(() => !props.disabled && props.actions.length > 0 && (props.open ?? wanted.value))
function want(next: boolean) {
  if (next === wanted.value) return
  wanted.value = next
  emit("update:open", next)
}

/* ---- which edge ---- */

const rtl = () => !!root.value && nodeWindow(root.value).getComputedStyle(root.value).direction === "rtl"
function fixedEdge(): Edge | null {
  if (props.side === "top" || props.side === "bottom") return props.side
  if (props.side === "start") return rtl() ? "right" : "left"
  if (props.side === "end") return rtl() ? "left" : "right"
  return null
}
const restingEdge = (): Edge => fixedEdge() ?? (props.side === "auto-y" ? "bottom" : rtl() ? "left" : "right")
const edge = ref<Edge>("right")

/* The edge nearest a point inside the frame: the one the pointer came in by, or a click was nearest. */
function edgeAt(x: number, y: number): Edge {
  const r = root.value!.getBoundingClientRect()
  const near: [Edge, number][] = []
  if (props.side !== "auto-y") near.push(["left", x - r.left], ["right", r.right - x])
  if (props.side !== "auto-x") near.push(["top", y - r.top], ["bottom", r.bottom - y])
  return near.reduce((a, b) => (b[1] < a[1] ? b : a))[0]
}
/* Only while shut: turning the strip to another edge mid-move would jump. */
function aim(next: Edge | null) {
  if (progress.value > 0.02) return
  edge.value = fixedEdge() ?? next ?? restingEdge()
}
const horizontal = computed(() => edge.value === "left" || edge.value === "right")

/* ---- the move ---- */

const stepped = () => look.value.motion === "stepped" || prefersReducedMotion(view())
const progressSpring = useSpring(0, () => ({ bounce: look.value.motion === "spring" ? props.bounce : 0 }), view)
const progress = progressSpring.value
const thickness = computed(() => props.thickness ?? (props.variant === "buttons" ? 56 : 88))
const PAD = 6
const box = ref({ w: 0, h: 0 })
useResizeObserver(root, (_, el) => (box.value = { w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }), { immediate: true })

function settle(velocity?: number) {
  const target = open.value ? 1 : 0
  if (stepped()) progressSpring.set(target)
  else void progressSpring.to(target, velocity === undefined ? undefined : { velocity })
}
watch(open, () => settle())

const contentStyle = computed(() => {
  const p = progress.value
  if (!p) return undefined
  const t = thickness.value
  const away = edge.value === "left" || edge.value === "top" ? 1 : -1
  if (props.mode === "slide") return { translate: horizontal.value ? `${away * t * p}px 0` : `0 ${away * t * p}px` }
  const span = horizontal.value ? box.value.w : box.value.h
  const origin = { left: "right center", right: "left center", top: "center bottom", bottom: "center top" }[edge.value]
  // Shrunk from the far edge and nudged off it, so it keeps the strip's own margin all round.
  const shift = -away * PAD * p
  return {
    scale: String(span > t + PAD ? 1 - ((t + PAD) / span) * p : 1),
    translate: horizontal.value ? `${shift}px 0` : `0 ${shift}px`,
    transformOrigin: origin,
  }
})
const stripStyle = computed(() => (horizontal.value ? { width: `${thickness.value}px` } : { height: `${thickness.value}px` }))

/* ---- pointer ---- */

let hovered = false
let focused = false
/* Escape shuts it while the pointer or focus is still there; leaving lifts that. */
let dismissed = false
let leaveTimer: ReturnType<typeof setTimeout> | undefined
const pressed = ref(false)
const sync = () => want(!dismissed && (hovered || focused || pressed.value))

function onEnter(event: PointerEvent) {
  if (props.trigger !== "hover" || event.pointerType === "touch") return
  clearTimeout(leaveTimer)
  if (!open.value) aim(edgeAt(event.clientX, event.clientY))
  hovered = true
  sync()
}
function onLeave(event: PointerEvent) {
  if (event.pointerType === "touch") return
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => {
    hovered = false
    if (!focused) dismissed = false
    sync()
  }, 120)
}
function onClick(event: MouseEvent) {
  if (props.trigger !== "press" || props.disabled) return
  if ((event.target as Element).closest("[data-part=strip]")) return
  if (!open.value) aim(edgeAt(event.clientX, event.clientY))
  dismissed = false
  pressed.value = !open.value
  if (pressed.value) sound.play("open")
  sync()
}

/* A press- or swipe-opened strip closes on a press outside. */
function onOutside(event: PointerEvent) {
  if (root.value?.contains(event.target as Node)) return
  pressed.value = false
  sync()
}
watch(pressed, (now, _, onCleanup) => {
  const doc = root.value?.ownerDocument
  if (!now || !doc) return
  doc.addEventListener("pointerdown", onOutside, true)
  onCleanup(() => doc.removeEventListener("pointerdown", onOutside, true))
})

/* Touch: the content follows the finger aside; past half (or a flick) it stays open. */
const swipeAxis = computed(() => (props.side === "top" || props.side === "bottom" || props.side === "auto-y" ? "y" : "x"))
let dragFrom = 0
useGesture(root, {
  enabled: () => !props.disabled && props.actions.length > 0,
  pointerTypes: ["touch", "pen"],
  axis: swipeAxis.value,
  ignore: "[data-part=strip]",
  onDragStart: (state) => {
    if (progress.value < 0.02) {
      const d = swipeAxis.value === "x" ? state.movement.x : state.movement.y
      // Pulled left, the strip comes in on the right.
      aim(swipeAxis.value === "x" ? (d < 0 ? "right" : "left") : d < 0 ? "bottom" : "top")
    }
    dragFrom = progress.value
  },
  onDrag: (state) => {
    const d = horizontal.value ? state.movement.x : state.movement.y
    const away = edge.value === "left" || edge.value === "top" ? 1 : -1
    progressSpring.set(clamp(dragFrom + (away * d) / thickness.value, 0, 1.15))
  },
  onDragEnd: (state) => {
    const v = horizontal.value ? state.velocity.x : state.velocity.y
    const away = edge.value === "left" || edge.value === "top" ? 1 : -1
    const fling = (away * v * 1000) / thickness.value
    const next = state.cancelled ? open.value : Math.abs(fling) > 3 ? fling > 0 : progress.value > 0.5
    pressed.value = next
    if (next && !open.value) sound.play("open")
    sync()
    settle(fling)
  },
})

/* ---- focus and keys ---- */

function onFocusin(event: FocusEvent) {
  // A click focusing the frame is the pointer's business; only the keyboard's focus opens it.
  if (event.target === root.value && !root.value?.matches(":focus-visible")) return
  if (!open.value) aim(null)
  focused = true
  sync()
}
function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && root.value?.contains(next)) return
  focused = false
  if (!hovered) dismissed = false
  sync()
}

const active = ref(-1)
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
/* The frame keeps the focus but stays shut until it is left and come back to. */
function close() {
  dismissed = true
  pressed.value = false
  sync()
  root.value?.focus({ preventScroll: true })
}
function onKeydown(event: KeyboardEvent) {
  if (props.disabled || event.defaultPrevented) return
  const key = event.key
  const inStrip = (event.target as Element) !== root.value
  if (key === "Escape") {
    if (!open.value) return
    close()
  } else if (!inStrip) {
    if (key !== "Enter" && key !== " " && !key.startsWith("Arrow")) return
    if (event.target !== root.value) return
    dismissed = false
    if (!open.value) aim(null)
    focused = true
    sync()
    focusAt(tabStop.value)
  } else {
    const from = active.value >= 0 ? active.value : tabStop.value
    if (key === "ArrowRight" || key === "ArrowDown") focusAt(enabledFrom(from, 1))
    else if (key === "ArrowLeft" || key === "ArrowUp") focusAt(enabledFrom(from, -1))
    else if (key === "Home") focusAt(enabledFrom(-1, 1))
    else if (key === "End") focusAt(enabledFrom(0, -1))
    else return
  }
  event.preventDefault()
  event.stopPropagation()
}

function run(i: number) {
  const item = props.actions[i]
  if (!item || item.disabled) return
  sound.play("tap")
  item.onSelect?.()
  emit("select", item)
  if (props.trigger === "press" || pressed.value) {
    pressed.value = false
    sync()
  }
}

/* The tiles come in one after another, from the content's side, and leave in reverse. */
function tileStyle(i: number) {
  const n = props.actions.length
  const order = open.value ? i : n - 1 - i
  const away = edge.value === "left" || edge.value === "top" ? -1 : 1
  const shift = open.value ? 0 : away * 12
  return {
    translate: horizontal.value ? `${shift}px 0` : `0 ${shift}px`,
    transitionDelay: stepped() ? "0ms" : `${order * props.stagger}ms`,
  }
}
function tileTone(item: ActionFanItem) {
  if (item.disabled) return "cursor-not-allowed border-line bg-surface-raised text-muted opacity-50"
  return item.danger
    ? "border-line bg-surface-raised text-ink hover:border-danger/40 hover:bg-danger-soft hover:text-danger focus-visible:text-danger"
    : "border-line bg-surface-raised text-ink hover:border-brand/40 hover:bg-brand-soft hover:text-brand focus-visible:text-brand"
}
const labelled = computed(() => props.variant === "tiles" && props.showLabels)
const tipSide = computed(() => edge.value)
const keyOf = (item: ActionFanItem, i: number) => item.id ?? `${item.label}-${i}`

onMounted(() => aim(null))
onBeforeUnmount(() => clearTimeout(leaveTimer))

const ui = useUi<RevealActionsPart>(
  "revealActions",
  () => ({
    root: `group/reveal relative isolate block overflow-hidden rounded-card bg-surface-soft outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${swipeAxis.value === "x" ? "touch-pan-y" : "touch-pan-x"}`,
    content: "relative z-10 size-full overflow-hidden will-change-transform",
    strip: "absolute z-0 flex",
    action: "lp-press flex items-center justify-center border shadow-sm outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring",
    icon: "",
    label: "max-w-full truncate text-xs font-medium",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <LpContextMenu :items="disabled ? [] : actions" :title="menuTitle">
    <div
      ref="root"
      v-bind="rest"
      :class="rootClass"
      :tabindex="disabled ? undefined : 0"
      :data-state="open ? 'open' : 'closed'"
      :data-side="edge"
      :data-mode="mode"
      data-lp-reveal-actions
      data-part="root"
      @pointerenter="onEnter"
      @pointerleave="onLeave"
      @click="onClick"
      @focusin="onFocusin"
      @focusout="onFocusout"
      @keydown="onKeydown"
    >
      <!-- Sliding, the frame clips the outer corners and the edge toward the actions stays straight; squeezed, the content is a smaller card of its own. -->
      <div
        :class="[ui.content, mode === 'squeeze' && 'rounded-[max(4px,calc(var(--radius-card)-4px))]']"
        :style="contentStyle"
        data-part="content"
      >
        <slot />
      </div>
      <div
        role="group"
        :aria-label="labels.group"
        :inert="!open || undefined"
        :class="[
          ui.strip,
          {
            'inset-y-0 left-0 flex-col': edge === 'left',
            'inset-y-0 right-0 flex-col': edge === 'right',
            'inset-x-0 top-0': edge === 'top',
            'inset-x-0 bottom-0': edge === 'bottom',
          },
        ]"
        :style="[stripStyle, { padding: `${PAD}px`, gap: `${PAD}px` }]"
        :data-variant="variant"
        data-part="strip"
      >
        <!-- Tiles share the strip out evenly, each filling its part of it. -->
        <LpTooltip v-for="(item, i) in actions" :key="keyOf(item, i)" :content="item.label" :side="edge" :disabled="labelled" label>
          <button
            type="button"
            :tabindex="i === tabStop ? 0 : -1"
            :aria-disabled="item.disabled ? 'true' : undefined"
            :data-index="i"
            data-part="action"
            :class="[
              ui.action,
              tileTone(item),
              variant === 'buttons'
                ? 'm-auto size-10 shrink-0 rounded-full'
                : 'min-h-0 min-w-0 flex-1 rounded-[max(4px,calc(var(--radius-card)-6px))] px-1',
            ]"
            @click.stop="run(i)"
            @focus="active = i"
          >
            <span
              class="flex min-w-0 max-w-full flex-col items-center gap-1 transition-[opacity,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
              :class="[open ? 'opacity-100' : 'opacity-0', stepped() && 'transition-none']"
              :style="tileStyle(i)"
            >
              <LpIcon :name="item.icon" :size="20" :class="ui.icon || undefined" data-part="icon" />
              <span v-if="labelled" :class="ui.label" data-part="label">{{ item.label }}</span>
            </span>
          </button>
        </LpTooltip>
      </div>
    </div>
  </LpContextMenu>
</template>
