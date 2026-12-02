<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The liquid toggle's parts, for its `ui` prop, `lpConfig({ ui: { liquidToggle } })` and `[data-part]` CSS. */
export type LiquidTogglePart = "root" | "track" | "fill" | "thumb" | "label"
</script>

<script setup lang="ts">
/*
 * A switch with some give: the thumb stretches as it runs across, wobbles as
 * it lands, and the colour pours in behind it from the side it left. For the
 * one switch a page is about (a feature flag on its own card, "go live"),
 * not for a settings list; LpSwitch is the everyday one.
 *
 *   <LpLiquidToggle v-model="live" label="Go live" />
 *
 * - A button with role switch: Space and Enter flip it, a screen reader hears
 *   on and off. `label` (or the default slot) names it and sits beside it;
 *   without one, pass `aria-label`.
 * - The stretch is a script animation of the thumb's scale only, so it never
 *   fights the travel; under reduced motion the thumb just moves.
 * - Plays the toggle sound when sound is on.
 */
import { computed, ref, useId, useSlots } from "vue"
import { durationToken, prefersReducedMotion } from "../composables/easing"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useSound } from "../sound/useSound"

const props = withDefaults(
  defineProps<{
    label?: string
    disabled?: boolean
    /** Class overrides per part: root, track (the switch itself), fill (the colour that pours in), thumb (the knob), label. */
    ui?: UiOverrides<LiquidTogglePart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Toggle, Reset to
     * default. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the toggle's. */
    menuItems?: ContextMenuItemDef[]
    /** What the menu's "Reset to default" puts back. Default: off. */
    defaultValue?: boolean
  }>(),
  { disabled: false, ui: undefined, menu: true },
)
const on = defineModel<boolean>({ default: false })
const sound = useSound()
const slots = useSlots()
const labelled = computed(() => Boolean(props.label || slots.default))
const labelId = useId()

const thumb = ref<HTMLElement | null>(null)

function flip() {
  if (props.disabled) return
  // The sound follows the new state, read before the model writes back (with v-model it does on the parent's render).
  const next = !on.value
  on.value = next
  sound.play(next ? "toggle-on" : "toggle-off")
  const el = thumb.value
  if (!el || prefersReducedMotion(el.ownerDocument.defaultView ?? undefined)) return
  el.animate(
    [
      { scale: "1 1" },
      { scale: "1.55 0.8", offset: 0.35 },
      { scale: "0.9 1.08", offset: 0.68 },
      { scale: "1.04 0.97", offset: 0.85 },
      { scale: "1 1" },
    ],
    { duration: durationToken("duration-slow", 320, el) * 1.5, easing: "ease-out" },
  )
}

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    m.toggleItem(flip),
    m.resetItem(() => on.value !== !!props.defaultValue && flip(), on.value === !!props.defaultValue),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event, true)
    return target && (props.menu && !props.disabled) ? target : null
  },
  (m) => ({ title: props.label, items: joinMenus(menuFor(m), props.menuItems) }),
)

const ui = useUi<LiquidTogglePart>(
  "liquidToggle",
  () => ({
    root: "inline-flex items-center gap-3 text-sm text-ink",
    track:
      "group/liquid relative h-8 w-14 shrink-0 overflow-hidden rounded-pill border border-line outline-none transition-[background-color,opacity] [transition-duration:0s,var(--duration-medium)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-55",
    fill: "absolute inset-0 bg-brand transition-[clip-path] duration-[var(--duration-slow)] ease-[var(--ease-travel)] [--lp-pour-at:1rem] motion-reduce:transition-none rtl:[--lp-pour-at:calc(100%-1rem)]",
    thumb:
      "absolute left-1 top-1/2 size-6 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25),inset_0_-2px_4px_rgb(0_0_0/0.08),inset_0_2px_3px_rgb(255_255_255/0.9)] transition-[translate] duration-[var(--duration-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none rtl:left-auto rtl:right-1",
    label: "select-none",
  }),
  () => props.ui,
)

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <span :class="rootClass" data-lp-liquid-toggle data-part="root" :data-state="on ? 'on' : 'off'" @contextmenu="menuHost.onContextMenu">
    <button
      v-bind="rest"
      type="button"
      role="switch"
      :aria-checked="on ? 'true' : 'false'"
      :aria-labelledby="labelled ? labelId : undefined"
      :disabled="disabled"
      data-part="track"
      :class="[ui.track, on ? 'border-transparent bg-brand delay-[var(--duration-slow)] motion-reduce:delay-0' : 'bg-surface-soft']"
      @click="flip"
    >
      <!-- The colour, poured in from where the thumb started. Once it is in,
           the track takes the colour too, so the rounded ends have no dark
           track under their antialiased edge to show as a rim. -->
      <span
        :class="ui.fill"
        data-part="fill"
        :style="{ clipPath: on ? 'circle(150% at var(--lp-pour-at) 50%)' : 'circle(0% at var(--lp-pour-at) 50%)' }"
        aria-hidden="true"
      />
      <span
        ref="thumb"
        :class="[ui.thumb, on ? 'translate-x-[1.375rem] rtl:-translate-x-[1.375rem]' : '']"
        data-part="thumb"
        aria-hidden="true"
      />
    </button>
    <span v-if="labelled" :id="labelId" :class="ui.label" data-part="label" @click="flip">
      <slot>{{ label }}</slot>
    </span>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </span>
</template>
