<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The reactions' parts, for their `ui` prop, `lpConfig({ ui: { reactions } })` and `[data-part]` CSS. */
export type ReactionsPart = "root" | "item" | "glyph" | "count" | "add" | "picker"

/** Wording of LpReactions. */
export type ReactionsLabels = {
  /** The add button's name. */
  add: string
  /** A pill's name: "{emoji} {count}, reacted by you" is built from these. */
  count: string
  mine: string
  /** The group's name. */
  group: string
  /** Names of the default choices, shown in the picker's tip. */
  thumbsUp: string
  heart: string
  joy: string
  tada: string
  wow: string
  sad: string
  fire: string
  eyes: string
}

/** A choice the add button offers: the emoji, or the emoji with its name for the picker's tip. */
export type ReactionChoice = string | { emoji: string; label: string }

/** One reaction under a message or a post. */
export interface Reaction {
  emoji: string
  count: number
  /** The viewer is among those who reacted. */
  mine?: boolean
  /** Who reacted, for the tooltip (the first few). */
  people?: string[]
}
</script>

<script setup lang="ts">
/*
 * Reactions under a message, a post, a changelog entry: a pill per emoji with
 * its count, the viewer's own ones lit, and a button to add one from a short
 * palette.
 *
 *   <LpReactions :items="reactions" @toggle="react" />
 *
 * - Controlled: a press emits `toggle(emoji, on)` and the app updates `items`
 *   (and its server). A new pill pops in, the count rolls, and a reaction the
 *   viewer adds floats a copy of its emoji up and away.
 * - Picked from the add button's picker, the reaction travels: its pill is
 *   laid out first (a new one appears with its count still at the old
 *   number), then a copy of the emoji arcs from the picker to it (420–600ms
 *   by distance), lands with a squash (220ms, --ease-spring) and pops; only
 *   then does the count roll. Shift keeps the picker open and each pick flies
 *   on its own. Under reduced motion the count simply changes.
 * - `choices` is the palette the add button offers; one already on the list
 *   just toggles it. A choice can carry its name (`{ emoji, label }`) for the
 *   picker's tip; the default ones are named by the labels. `max` caps how
 *   many different emoji a list may hold.
 * - The pill's tooltip names who reacted (`people`).
 * - Pills are toggle buttons (`aria-pressed`); the palette is a grid of
 *   buttons in a popover.
 */
import LpEmojiPicker from "./LpEmojiPicker.vue"
import { useFocusKeeper } from "../composables/useFocusKeeper"
import { computed, nextTick, onBeforeUnmount, reactive, ref } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import LpIcon from "./LpIcon.vue"
import LpNumberFlow from "./LpNumberFlow.vue"
import LpPopover from "./LpPopover.vue"
import LpTooltip from "./LpTooltip.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

const props = withDefaults(
  defineProps<{
    items: Reaction[]
    /** What the add button offers: emoji, or `{ emoji, label }` to name one in the picker's tip. */
    choices?: ReactionChoice[]
    /** Most different emoji the list may hold; the add button goes at the cap. */
    max?: number
    disabled?: boolean
    size?: "sm" | "md"
    labels?: Partial<ReactionsLabels>
    /**
     * Classes for the parts: root (the row), item (each reaction's pill, under
     * its own and mine colours), glyph (the emoji in it), count (its number),
     * add (the add button), picker (the add button's floating panel).
     */
    ui?: UiOverrides<ReactionsPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): on a reaction,
     * Remove my reaction (or add it) and Copy emoji; everywhere, Add reaction
     * with the choices. False leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the reactions'. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { choices: () => ["👍", "❤️", "😂", "🎉", "😮", "😢", "🔥", "👀"], max: 20, size: "md", menu: true },
)

const emit = defineEmits<{
  /** The viewer added (`on`) or took back a reaction. */
  (e: "toggle", emoji: string, on: boolean): void
}>()

const labels = useLabels<ReactionsLabels>(
  "reactions",
  {
    add: "Add reaction",
    count: "{emoji} {count}",
    mine: "including you",
    group: "Reactions",
    thumbsUp: "thumbs up",
    heart: "red heart",
    joy: "tears of joy",
    tada: "party popper",
    wow: "surprised",
    sad: "crying",
    fire: "fire",
    eyes: "eyes",
  },
  () => props.labels,
)

const shown = computed(() => props.items.filter((r) => r.count > 0))
const canAdd = computed(() => !props.disabled && shown.value.length < props.max)
const pickerOpen = ref(false)
const sound = useSound()

function toggle(emoji: string, origin: HTMLElement | null) {
  if (props.disabled) return
  const current = props.items.find((r) => r.emoji === emoji)
  const on = !current?.mine
  if (on && origin) float(emoji, origin)
  if (on) sound.play("pop")
  emit("toggle", emoji, on)
}

/* The default choices know their names; any other emoji is its own. */
const NAMED: Record<string, keyof ReactionsLabels> = {
  "👍": "thumbsUp",
  "❤️": "heart",
  "😂": "joy",
  "🎉": "tada",
  "😮": "wow",
  "😢": "sad",
  "🔥": "fire",
  "👀": "eyes",
}
const palette = computed(() =>
  props.choices.map((c) => {
    if (typeof c !== "string") return { id: c.emoji, label: c.label, char: c.emoji }
    const key = NAMED[c]
    return { id: c, label: key ? labels.value[key] : c, char: c }
  }),
)

/* Shift with a pick keeps the picker open, to add several at once. */
function pick(emoji: string, keep = false, picked?: HTMLElement) {
  if (!keep) pickerOpen.value = false
  const current = props.items.find((r) => r.emoji === emoji)
  if (!props.disabled && !current?.mine && picked && root.value && !prefersReducedMotion(nodeWindow(root.value))) {
    flyFrom(emoji, current?.count ?? 0, picked)
    return
  }
  // It rises from its pill, or from the add button for a reaction not on the list yet.
  const from = (selector: string) => root.value?.querySelector<HTMLElement>(selector) ?? null
  land(emoji)
  toggle(emoji, from(`[data-emoji="${CSS.escape(emoji)}"]`) ?? from("[data-lp-reactions-add]"))
}

/*
 * The flight from the picker to the pill. The pill is laid out first (the
 * app has just been told, and Vue renders it on the next tick) with its count
 * held at the number before, and a new pill holds its emoji back: the copy in
 * flight is that emoji, arriving. When it lands the pill squashes, the pop is
 * heard and the hold lets go, so the count rolls only then.
 */
const held = reactive(new Map<string, number>())
const arriving = reactive(new Set<string>())
const flights = new Map<string, Animation>()
function land(emoji: string) {
  flights.get(emoji)?.cancel()
  flights.delete(emoji)
  held.delete(emoji)
  arriving.delete(emoji)
}
const countOf = (r: Reaction) => held.get(r.emoji) ?? r.count
onBeforeUnmount(() => [...flights.values()].forEach((a) => a.cancel()))

function flyFrom(emoji: string, before: number, picked: HTMLElement) {
  land(emoji)
  const start = picked.getBoundingClientRect()
  const glyph = picked.querySelector<HTMLElement>("[aria-hidden='true']") ?? picked
  const startFont = Number.parseFloat(nodeWindow(glyph).getComputedStyle(glyph).fontSize) || 20
  held.set(emoji, before)
  if (!props.items.some((r) => r.emoji === emoji && r.count > 0)) arriving.add(emoji)
  emit("toggle", emoji, true)
  void nextTick(() => {
    const host = root.value
    const pill = host?.querySelector<HTMLElement>(`[data-emoji="${CSS.escape(emoji)}"]`)
    const target = pill?.querySelector<HTMLElement>("[data-part='glyph']")
    // The app did not put it on the list (yet): no pill to fly to.
    if (!host || !pill || !target) {
      land(emoji)
      sound.play("pop")
      return
    }
    const doc = host.ownerDocument
    const end = target.getBoundingClientRect()
    const endFont = Number.parseFloat(nodeWindow(target).getComputedStyle(target).fontSize) || 14
    const x0 = start.left + start.width / 2
    const y0 = start.top + start.height / 2
    const dx = end.left + end.width / 2 - x0
    const dy = end.top + end.height / 2 - y0
    const dist = Math.hypot(dx, dy)
    // An arc, not a line: the control point lifted above the middle, more for a longer trip.
    const lift = Math.min(140, 36 + dist * 0.3)
    const cx = dx / 2
    const cy = Math.min(0, dy) / 2 - lift
    const k = durationToken("duration-slow", 320, host) / 320
    const ghost = doc.createElement("span")
    ghost.textContent = emoji
    ghost.setAttribute("aria-hidden", "true")
    ghost.dataset.lpReactionFlight = ""
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${x0}px`,
      top: `${y0}px`,
      fontSize: `${startFont}px`,
      lineHeight: "1",
      pointerEvents: "none",
      zIndex: "var(--z-tooltip, 70)",
      willChange: "transform",
    })
    doc.body.append(ghost)
    const STEPS = 16
    const frames: Keyframe[] = []
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS
      const x = 2 * (1 - t) * t * cx + t * t * dx
      const y = 2 * (1 - t) * t * cy + t * t * dy
      // Grows a little as it lifts off, and arrives at the pill's own size.
      const scale = (1 + (endFont / startFont - 1) * t) * (1 + 0.25 * Math.sin(Math.PI * t))
      frames.push({ transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})` })
    }
    const flight = ghost.animate(frames, {
      duration: Math.min(600, Math.max(420, 420 + dist * 0.45)) * k,
      easing: easingToken("ease-emphasized", undefined, host),
      fill: "forwards",
    })
    flights.set(emoji, flight)
    flight.finished.then(
      () => {
        ghost.remove()
        if (flights.get(emoji) !== flight) return
        flights.delete(emoji)
        held.delete(emoji)
        arriving.delete(emoji)
        sound.play("pop")
        // The squash: flattened on impact, springing back to round.
        pill.animate([{ transform: "scale(1.16, 0.8)" }, { transform: "none" }], {
          duration: 220 * k,
          easing: easingToken("ease-spring", "cubic-bezier(0.28, 1.3, 0.36, 1)", host),
        })
      },
      () => ghost.remove(),
    )
  })
}

/* A copy of the emoji rising off the pill: the reaction was sent. */
const root = ref<HTMLElement | null>(null)
function float(emoji: string, origin: HTMLElement) {
  const host = root.value
  if (!host || prefersReducedMotion()) return
  const doc = host.ownerDocument
  const ghost = doc.createElement("span")
  ghost.textContent = emoji
  ghost.setAttribute("aria-hidden", "true")
  const a = origin.getBoundingClientRect()
  const b = host.getBoundingClientRect()
  Object.assign(ghost.style, {
    position: "absolute",
    left: `${a.left - b.left + 8}px`,
    top: `${a.top - b.top}px`,
    pointerEvents: "none",
    fontSize: "1.1em",
    zIndex: "20",
  })
  host.append(ghost)
  const drift = (Math.random() - 0.5) * 24
  ghost
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${drift / 2}px, -22px) scale(1.35)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${drift}px, -42px) scale(0.9)`, opacity: 0 },
      ],
      // Twice the slow step: the emoji has to be seen leaving, not just gone.
      { duration: durationToken("duration-slow", 320, host) * 2, easing: easingToken("ease-emphasized", undefined, host) },
    )
    .finished.finally(() => ghost.remove())
}

// The reaction a right-click (or Shift+F10 on a focused pill) landed on.
const pillAt = (target: Element | null) => target?.closest<HTMLElement>("[data-emoji]") ?? null
function menuFor(m: UseMenuItems, target: Element): ContextMenuItemDef[] {
  const l = m.labels.value
  const pill = pillAt(target)
  const r = pill && props.items.find((x) => x.emoji === pill.dataset.emoji)
  const out: ContextMenuItemDef[] = []
  if (r) {
    out.push(
      { label: r.mine ? l.removeMine : `${l.addReaction} ${r.emoji}`, icon: r.mine ? "lucide:x" : "lucide:smile-plus", onSelect: () => toggle(r.emoji, pill) },
      m.copyItem(r.emoji),
    )
  }
  if (canAdd.value) {
    out.push({
      label: l.addReaction,
      icon: "lucide:smile-plus",
      separatorBefore: out.length > 0,
      children: palette.value.map((c) => ({ label: `${c.char}  ${c.label}`, selected: !!props.items.find((x) => x.emoji === c.char)?.mine, onSelect: () => pick(c.char) })),
    })
  }
  return out
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !props.disabled && (!!pillAt(target) || canAdd.value || !!props.menuItems?.length)) ? target : null
  },
  (m, target) => joinMenus(menuFor(m, target), props.menuItems),
)

function pillName(r: Reaction) {
  const base = labels.value.count.replace("{emoji}", r.emoji).replace("{count}", String(r.count))
  return r.mine ? `${base}, ${labels.value.mine}` : base
}

const PILL = {
  sm: "h-6 gap-1 px-1.5 text-xs",
  md: "h-7 gap-1.5 px-2 text-sm",
} as const

// Focus on a control that goes away (removed, disabled) moves to the one now in its place, not to <body>.
useFocusKeeper(root)
const ui = useUi<ReactionsPart>(
  "reactions",
  () => ({
    root: "relative flex flex-wrap items-center gap-1.5",
    item: "lp-tap inline-flex select-none items-center rounded-full border font-medium tabular-nums lp-press active:scale-90 motion-reduce:active:scale-100 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55",
    glyph: "leading-none",
    count: "",
    add: "lp-tap inline-grid place-items-center rounded-full border border-dashed border-line text-muted lp-press hover:border-line-strong hover:text-ink active:scale-90 outline-none focus-visible:ring-2 focus-visible:ring-ring",
    picker: "w-auto p-1.5",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root" data-part="root" v-bind="rest" :class="rootClass" role="group" :aria-label="labels.group" data-lp-reactions @contextmenu="menuHost.onContextMenu">
    <TransitionGroup
      enter-active-class="transition-[opacity,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
      enter-from-class="scale-50 opacity-0"
      leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] ease-out motion-reduce:transition-none"
      leave-to-class="scale-75 opacity-0"
      move-class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]"
    >
      <span v-for="r in shown" :key="r.emoji" class="inline-flex">
      <LpTooltip :content="r.people?.length ? r.people.join(', ') : undefined" :disabled="!r.people?.length">
        <button
          type="button"
          data-part="item"
          :class="[
            ui.item,
            PILL[size],
            r.mine ? 'border-brand/60 bg-brand/15 text-brand' : 'border-line bg-surface-soft text-muted-strong hover:border-line-strong',
          ]"
          :aria-pressed="r.mine ? 'true' : 'false'"
          :disabled="disabled"
          :data-emoji="r.emoji"
          @click="toggle(r.emoji, $event.currentTarget as HTMLElement)"
        >
          <span
            :class="[ui.glyph, arriving.has(r.emoji) ? 'opacity-0' : '']"
            aria-hidden="true"
            data-part="glyph"
          >{{ r.emoji }}</span>
          <LpNumberFlow :value="countOf(r)" :duration="320" aria-hidden="true" :class="ui.count || undefined" data-part="count" />
          <!-- The name as text rather than aria-label: the visible emoji and count are in it. -->
          <span class="sr-only">{{ pillName(r) }}</span>
        </button>
      </LpTooltip>
      </span>
    </TransitionGroup>

    <LpPopover v-if="canAdd" v-model:open="pickerOpen" side="top" :panel-class="ui.picker" :aria-label="labels.add">
      <template #trigger>
        <button
          type="button"
          data-part="add"
          :class="[ui.add, size === 'sm' ? 'size-6' : 'size-7']"
          :aria-label="labels.add"
          data-lp-reactions-add
        >
          <LpIcon name="lucide:smile-plus" :size="size === 'sm' ? 13 : 15" />
        </button>
      </template>
      <!-- The kit's emoji picker with one set, the reactions on offer: its grid, arrows and Shift-to-keep. -->
      <LpEmojiPicker
        :sets="[{ id: 'reactions', label: labels.add, items: palette }]"
        :pressed="items.filter((r) => r.mine).map((r) => r.emoji)"
        :searchable="false"
        :columns="4"
        @pick="(item, how) => pick(item.char ?? item.id, how.keep, how.from)"
      />
    </LpPopover>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>
