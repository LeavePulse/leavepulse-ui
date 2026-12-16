<script lang="ts">
// The root class is merged with the consumer's (useMergedClass), so the raw
// `class` must not also land on the span unmerged.
export default { inheritAttrs: false }

/** Wording of the badge's remove button. */
export type BadgeLabels = {
  remove: string
}

/** The badge's parts, for its `ui` prop, `lpConfig({ ui: { badge } })` and `[data-part]` CSS. */
export type BadgePart = "root" | "frame" | "content" | "dot" | "icon" | "remove" | "press"
</script>

<script setup lang="ts">
import { tv, type VariantProps } from "tailwind-variants"
import { computed, useSlots } from "vue"
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink, type LinkTarget } from "./link"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { BADGE_REMOVE } from "./badge"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import { slotText } from "./slotText"
import { TONES } from "./tone"

const badge = tv({
  /*
   * `align-middle` and a line-height pinned to the box, because the default
   * `inline-flex` baseline is the one thing a badge must not bring with it: a
   * badge dropped next to a text-sm heading sat a pixel or two off the text's
   * baseline and pushed the whole row taller, so a section title grew a step
   * the moment it gained a status. The badge now occupies the height it says it
   * does and leaves the line it sits on alone.
   */
  /*
   * A status changes while it is watched, so the change shows as one: the
   * colours ease between tones, the width eases (LpShift) and plain text rolls
   * to the new word (LpRollingText); a switch of `size` eases the padding, the
   * height and the text size the same way. The outline tone draws its edge as an
   * inset ring rather than a border, so switching to it neither adds a pixel
   * nor snaps: the ring is there in every tone, transparent.
   */
  base: "inline-flex shrink-0 items-center rounded-pill align-middle font-medium leading-[1.2] ring-1 ring-transparent ring-inset transition-[color,background-color,box-shadow,font-size,padding,height] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
  variants: {
    size: {
      // Fits inside a text-sm line without growing it — for a badge beside a
      // heading, in a table cell, or anywhere a row's height is already set.
      sm: "h-[18px] px-1.5 text-[11px]",
      md: "px-2.5 py-0.5 text-xs",
      lg: "px-3 py-1 text-sm",
    },
    /*
     * The kit's tones (tone.ts) under every name they go by, so a badge and a
     * tinted row in one tone are one colour. `warning` is partial trouble,
     * which every status surface eventually needs: without it a half-failed
     * thing has to render as either fine or broken.
     */
    tone: {
      neutral: TONES.neutral.chip,
      muted: TONES.neutral.chip,
      brand: TONES.brand.chip,
      info: TONES.brand.chip,
      action: TONES.success.chip,
      success: TONES.success.chip,
      ok: TONES.success.chip,
      warning: TONES.warning.chip,
      accent: TONES.warning.chip,
      danger: TONES.danger.chip,
      error: TONES.danger.chip,
      outline: "text-ink ring-line",
    },
    // A chip that can be taken away (a tag, a filter in force): the ✕ sits
    // tight to the trailing edge, so that side keeps only a hair of padding.
    removable: {
      true: "gap-1 pr-1",
    },
    // A chip that is pressed: a filter toggle, a role that opens its menu.
    interactive: {
      true: "lp-tap lp-press cursor-pointer select-none outline-none hover:ring-current/35 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 disabled:cursor-not-allowed disabled:opacity-55",
    },
    // On: the edge drawn in the chip's own colour.
    pressed: { true: "ring-current/70 hover:ring-current/70" },
    // Long words (a role name) wrap and the chip grows to their height.
    wrap: { true: "h-auto max-w-full rounded-[0.75em] py-0.5 text-start" },
  },
  defaultVariants: { tone: "neutral", size: "md" },
})

type BadgeVariants = VariantProps<typeof badge>

const props = withDefaults(defineProps<{
  tone?: BadgeVariants["tone"]
  /** `sm` is the one that does not disturb a text-sm line it sits on. */
  size?: BadgeVariants["size"]
  dot?: boolean
  /**
   * An icon before the words (any LpIcon name), drawn at the badge's text size
   * and in its tone's colour: a clock beside "2h", a shield beside a role. The
   * `leading` slot takes markup of your own in the same place.
   */
  icon?: string
  /** A ✕ after the content that emits `remove`: a tag, a filter chip. */
  removable?: boolean
  /** Accessible name of the ✕, e.g. "Remove tag alpha". */
  removeLabel?: string
  /**
   * Classes for the parts: root (the chip), frame (the box that eases its
   * width), content (the row of dot, icon and text), dot, icon, remove (the ✕ button),
   * press (the words' button on a chip that is both pressable and removable).
   */
  ui?: UiOverrides<BadgePart>
  /**
   * Right-click menu (Copy text, then `menuItems`). Default on; false leaves
   * the browser's own. Inside a row or a card that has a menu, the badge
   * leaves the right-click to it unless `menuItems` are given.
   */
  menu?: boolean
  /**
   * The app's actions, below the built-in Copy. Given, the badge also becomes
   * a Tab stop, so Shift+F10 reaches them; without, a badge is no stop.
   */
  menuItems?: ContextMenuItemDef[]
  /**
   * The chip is a button (or a link, with `to`/`href`): a filter that toggles,
   * a role that opens its menu (put it in LpDropdownMenu's trigger). Its
   * `@click` is the press. With `removable` the words are the button and the
   * ✕ sits beside it, so the two never nest.
   */
  interactive?: boolean
  /** A toggle chip: true is on (`aria-pressed`). Implies `interactive`. */
  pressed?: boolean
  /** Router destination: the chip is a link. */
  to?: LinkTarget
  /** Link URL: the chip is a link. */
  href?: string
  /** A pressable chip that cannot be pressed now. */
  disabled?: boolean
  /** The words wrap over lines (a long name) instead of staying on one; the chip grows to fit. */
  wrap?: boolean
}>(), { menu: true, pressed: undefined })

const emit = defineEmits<{
  /** The ✕ was pressed. */
  (e: "remove"): void
  /** The words were pressed, on a `removable` chip that is also `interactive` (on any other pressable chip, `@click`). */
  (e: "press", event: MouseEvent): void
}>()

defineSlots<{
  default?: () => unknown
  /** Before the words, in place of `icon`: an avatar, a flag, a custom mark. */
  leading?: () => unknown
  /** Replaces the ✕ (with `removable`), for a chip whose remove control is another primitive's. */
  remove?: () => unknown
}>()

const text = useLabels<BadgeLabels>("badge", { remove: "Remove" })

const linkComponent = useLinkComponent()
const link = computed(() => (props.disabled ? null : resolveLink(linkComponent.value, { to: props.to, href: props.href })))
const pressable = computed(() => props.interactive || props.pressed !== undefined || !!link.value)
/* The element that takes the press: the root itself, or (beside a ✕) the words. */
const press = computed(() => (!pressable.value ? null : link.value ?? { is: "button", props: { type: "button", disabled: props.disabled } }))
const pressOnRoot = computed(() => !!press.value && !props.removable)
const pressAttrs = computed(() =>
  press.value
    ? {
        ...press.value.props,
        "aria-pressed": props.pressed === undefined || link.value ? undefined : props.pressed ? "true" : "false",
        "aria-disabled": props.disabled && link.value ? "true" : undefined,
      }
    : {},
)

const slots = useSlots()
const ui = useUi<BadgePart>(
  "badge",
  () => ({
    root: badge({
      tone: props.tone,
      size: props.size,
      removable: props.removable,
      interactive: pressOnRoot.value,
      pressed: props.pressed === true,
      wrap: props.wrap,
    }),
    frame: "min-w-0",
    /*
     * With an icon first, the row's baseline would be the glyph's bottom edge,
     * and the frame's line grew under it: the chip stood 2px taller than a
     * plain one. Top-aligned, the row is exactly its line.
     */
    content: `inline-flex max-w-full items-center gap-1.5 ${props.wrap ? "whitespace-normal break-words" : "whitespace-nowrap"}${props.icon || slots.leading ? " align-top" : ""}`,
    press: "lp-tap -mx-1 min-w-0 cursor-pointer rounded-[inherit] px-1 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
    dot: "size-1.5 shrink-0 rounded-full bg-current",
    icon: "inline-flex shrink-0 items-center justify-center",
    remove: BADGE_REMOVE,
  }),
  () => props.ui,
)
const classes = useMergedClass(() => ui.value.root)

/* The icon matches the words' size: 11px text takes an 11px glyph, and so on. */
const ICON_SIZE = { sm: 11, md: 12, lg: 14 } as const
const iconSize = computed(() => ICON_SIZE[props.size ?? "md"])

// Plain words roll to the new ones; richer content only eases its width.
const plainText = () => slotText(slots.default)

const { host, tabindex, mark, ring } = useReadingMenu<string>({
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  // The words as read, taken when the menu opens: a chip's content may be markup.
  context: (event) => (event.currentTarget as HTMLElement).innerText.trim(),
  items: (b, words) => [b.copyItem(words)],
})
</script>

<template>
  <component
    :is="pressOnRoot ? press!.is : 'span'"
    data-lp-badge
    data-part="root"
    :tabindex="pressOnRoot ? undefined : tabindex"
    :data-lp-menu-host="mark"
    :data-pressed="pressed ? '' : undefined"
    v-bind="{ ...(pressOnRoot ? pressAttrs : {}), ...$attrs }"
    :class="[classes, pressOnRoot ? '' : ring]"
    @contextmenu="host.onContextMenu"
  >
    <component :is="press.is" v-if="press && !pressOnRoot" v-bind="pressAttrs" :class="ui.press" data-part="press" @click="emit('press', $event)">
      <LpShift axis="width" :class="ui.frame" data-part="frame">
        <span :class="ui.content" data-part="content">
          <span v-if="dot" :class="ui.dot" data-part="dot" />
          <span v-if="icon || $slots.leading" :class="ui.icon" data-part="icon" aria-hidden="true">
            <slot name="leading"><LpIcon :name="icon!" :size="iconSize" /></slot>
          </span>
          <LpRollingText v-if="!wrap && plainText() !== null" :value="plainText()!" align="start" />
          <slot v-else />
        </span>
      </LpShift>
    </component>
    <!-- min-w-0 / max-w-full: a chip given a max width truncates its words
         instead of spilling them past its edge. -->
    <LpShift v-else axis="width" :class="ui.frame" data-part="frame">
      <span :class="ui.content" data-part="content">
        <span v-if="dot" :class="ui.dot" data-part="dot" />
        <span v-if="icon || $slots.leading" :class="ui.icon" data-part="icon" aria-hidden="true">
          <slot name="leading"><LpIcon :name="icon!" :size="iconSize" /></slot>
        </span>
        <LpRollingText v-if="!wrap && plainText() !== null" :value="plainText()!" align="start" />
        <slot v-else />
      </span>
    </LpShift>
    <template v-if="removable">
      <slot name="remove">
        <button type="button" :class="ui.remove" data-part="remove" :aria-label="removeLabel ?? text.remove" @click="emit('remove')">
          <LpIcon name="lucide:x" :size="12" />
        </button>
      </slot>
    </template>
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </component>
</template>
