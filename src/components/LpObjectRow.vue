<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The row's parts, for its `ui` prop, `lpConfig({ ui: { objectRow } })` and `[data-part]` CSS. */
export type ObjectRowPart = "root" | "leading" | "skeleton" | "chip" | "body" | "title" | "text" | "meta" | "sub" | "content" | "trailing" | "value" | "valueHint" | "actions" | "chevron" | "link"
</script>

<script setup lang="ts">
/*
 * One object in a list, as a row rather than a table line: what it is on the
 * left (a status icon, an avatar), its name and one line about it, a value on
 * the right (a time, an amount, a countdown), and its actions at the end.
 *
 *   <LpObjectRow
 *     icon="lucide:key-round" icon-tone="success"
 *     title="Keycard #A-112" sub="Held by Mira · approved by Lex"
 *     value="12 d left" :to="`/keycards/112`"
 *   >
 *     <template #actions><LpButton size="sm" variant="ghost">Extend</LpButton></template>
 *   </LpObjectRow>
 *
 * A row is calmer than a table for lists people read rather than sort: no
 * column rules, no header, a 56-64px line with breathing room, the hover a
 * fill. LpPersonRow is this row with an avatar and a "You" mark.
 *
 * A row with `to` / `href` is a link across its whole width, and a row with a
 * `select` listener (or `interactive`) a button; the actions sit above that
 * surface, so a press on "Extend" does not also open the row. `selected`
 * marks it with the selection fill, or with `selectedLook="quiet"` with its
 * title and icon chip in the brand colour. `pinned` keeps it in view while its list
 * scrolls: it sticks to the top edge or the bottom one, whichever it would
 * leave by (the person's own row in a long ranking). In a page that scrolls
 * with the window it keeps clear of LpAppShell's header and bottom bar.
 *
 * The default slot is a free body under the title and `sub`: content that
 * wraps over as many lines as it needs (a fact with its detail, an entry with
 * its reason, a punishment with who gave it). The row then grows to fit and
 * its leading chip, value and actions sit at the top. It stays under the
 * row's link: a control of its own goes in `actions`.
 *
 *   <LpObjectRow icon="lucide:gavel" title="Warning" :to="`/cases/${id}`">
 *     {{ reason }}
 *     <template #actions><LpButton size="sm" variant="ghost">Revoke</LpButton></template>
 *   </LpObjectRow>
 */
import { computed, defineComponent, getCurrentInstance, inject, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { isHTMLElement } from "../composables/realm"
import { scrollParent } from "../composables/scroll"
import { useLinkComponent } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpSkeleton from "./LpSkeleton.vue"
import PressSurface from "./PressSurface.vue"
import { resolveLink, type LinkTarget } from "./link"
import { OBJECT_ROW_GROUP } from "./objectRowGroup"
import { TONES, toneOf, type ToneName } from "./tone"

const props = withDefaults(
  defineProps<{
    title?: string
    /** One line under the title: who, when, how. Ellipsized at its end (see `lines`); the `sub` slot is laid out as it is. */
    sub?: string
    /** Iconify name in the leading chip (a status, a kind). The `leading` slot takes anything else. */
    icon?: string
    /** Colour of the leading chip. */
    iconTone?: ToneName
    /** The value on the right: a time, an amount, a count. */
    value?: string | number
    /** A quiet line under the value; without a value it stands there alone. */
    valueHint?: string
    /** Colour of the value. */
    valueTone?: ToneName
    to?: LinkTarget
    href?: string
    /**
     * An arrow at the row's end that says it leads further. Drawn only while
     * the row opens something (a link, a `select` listener, `interactive`), so
     * a disabled row does not promise it. For a list where some rows open and
     * some do not; where all of them do, the hover says enough.
     */
    chevron?: boolean
    /** The row's link opens in a new tab (`target="_blank"`, `rel="noopener noreferrer"`). */
    external?: boolean
    /** A button even without a `select` listener (a row the app handles by delegation). */
    interactive?: boolean
    /** Marked as the selected one, with the selection fill. */
    selected?: boolean
    /**
     * How `selected` looks. `fill` (default) is the selection fill. `quiet`
     * leaves the row's background alone and marks it with the brand: the
     * title and icon chip in the brand colour, with no edge decoration.
     * For a list beside its detail (a list of servers, a picker), where a
     * filled row would weigh as much as the page it opens.
     */
    selectedLook?: "fill" | "quiet"
    /**
     * Stays in view while the list scrolls, stuck to whichever edge it would
     * leave by: under the app shell's sticky header and above its bottom bar
     * when the window scrolls, at the edges of the list's own scroller otherwise.
     */
    pinned?: boolean
    disabled?: boolean
    /**
     * Height: `md` 56px (default), `lg` 64px, `sm` 44px for a dense list, `xs`
     * 32px for one read like a menu (a lighter title, a smaller chip). Under a
     * finger every size keeps at least 44px.
     */
    size?: "xs" | "sm" | "md" | "lg"
    /**
     * Lines the title and the plain `sub` text may take before they end in an
     * ellipsis: 1 (default) keeps the row one even line, 2 lets a long name or
     * a long line about it wrap once (a narrow column, a phone) and the row
     * grows to fit. The `sub` slot's content is not clamped.
     */
    lines?: 1 | 2
    /**
     * Long texts wrap instead of ending in an ellipsis; false cuts them where
     * the app or a section asked for wrapping (`lpConfig({ text })`,
     * `data-lp-text`). Unset follows what is around the row.
     */
    wrap?: boolean
    /**
     * The actions move under the text when beside it they would leave it less
     * than about 10rem (a phone, a narrow column). Off by default: they stay
     * at the end of the line.
     */
    actionsWrap?: boolean
    loading?: boolean
    /** Accessible name of the row's link or button, when the title alone does not say what opens. */
    label?: string
    /** The row's own right-click menu (long-press on touch): anywhere on the row opens it, not just the actions button. */
    menu?: ContextMenuItemDef[]
    /** Whether a long press on touch opens that menu. Turn off where holding a row drags it, and the actions button has the same items. */
    menuTouch?: boolean
    /** Heading of that menu; the title by default. */
    menuTitle?: string
    /**
     * This row's value in an LpObjectRowGroup: the row becomes one of the
     * group's radios, picked by a press, Space or the arrow keys, and wears
     * `selected` while it is the group's value. Outside a group it does nothing.
     */
    option?: string
    /** Classes for the parts: root, leading, skeleton (what stands in for the picture while loading: a tile for an icon, else a circle), chip (the icon's tile), body, title, text (the title's words), sub, content (the default slot's wrapping body), trailing, value, valueHint, actions, chevron (the arrow at the end), link (the surface that opens the row). */
    ui?: UiOverrides<ObjectRowPart>
  }>(),
  { size: "md", lines: 1, interactive: false, chevron: false, menuTouch: true, selected: false, selectedLook: "fill", pinned: false, disabled: false, loading: false, external: false, wrap: undefined, actionsWrap: false },
)

const emit = defineEmits<{
  /** The row was opened (pressed, Enter or Space) and has no link. */
  (e: "select"): void
}>()

const slots = defineSlots<{
  /** A free body under the title and `sub`, wrapping over as many lines as it needs; the row grows to fit. */
  default?: () => unknown
  /** In place of the icon chip: an avatar, a thumbnail. */
  leading?: () => unknown
  title?: () => unknown
  /** After the title on its line: chips, a badge. It sits above the row's link, so its tooltips answer the pointer; a click on it still opens the row. */
  meta?: () => unknown
  /** In place of the `sub` text: badges, a line with a progress bar. Laid out as it is (a block of its own takes the body's width), not clipped to one line. */
  sub?: () => unknown
  /** In place of the value: a ring, a status, anything right-aligned. */
  trailing?: () => unknown
  /** Buttons at the end, above the row's own link. */
  actions?: () => unknown
}>()

const linkComponent = useLinkComponent()
/* A row titled only through the slot is named by what the slot drew. */
const titleId = useId()

/* Without a menu the row is not wrapped at all: a context-menu root per row of a long list costs for nothing.
   The lone node is returned bare, not in a fragment, so the row has a real root: a TransitionGroup moves it and a directive lands on it. */
const Bare = defineComponent({ setup: (_, { slots: inner }) => () => { const nodes = inner.default?.(); return nodes?.length === 1 ? nodes[0] : nodes } })
const shell = computed(() => (props.menu ? LpContextMenu : Bare))
const shellProps = computed(() => (props.menu ? { items: props.menu, title: props.menuTitle ?? props.title, touch: props.menuTouch } : {}))

/* A click on the meta (above the link, for its tooltips) opens the row the way the link would, unless it landed on a control of its own. */
function metaClick(event: MouseEvent) {
  const target = event.target as Element | null
  if (!target || target.closest("button, a, input, select, textarea, [role='button']")) return
  const row = (event.currentTarget as Element).closest("[data-lp-object-row]")
  const surface = row ? Array.from(row.children).find((child) => child.getAttribute("data-part") === "link") : null
  if (isHTMLElement(surface)) surface.click()
}
/* In an LpObjectRowGroup a row with an `option` is one of its radios, never a link. */
const group = inject(OBJECT_ROW_GROUP, null)
const radio = computed(() => !!group && props.option !== undefined)
const radioOff = computed(() => props.disabled || !!group?.disabled.value)
const isSelected = computed(() => (radio.value ? group!.value.value === props.option : props.selected))
const link = computed(() => (props.disabled || radio.value ? null : resolveLink(linkComponent.value, { to: props.to, href: props.href })))
const instance = getCurrentInstance()
const pressable = computed(() => (radio.value || (!props.disabled && (props.interactive || !!instance?.vnode.props?.onSelect))) && !link.value)
function pressed() {
  if (radio.value) {
    if (radioOff.value) return
    group!.pick(props.option!)
  }
  emit("select")
}

/*
 * A pinned row in a list that scrolls with the window sticks under the app
 * shell's header and above its bottom bar (`--lp-shell-top`, `--lp-shell-bottom`);
 * in a list with a scroller of its own the shell is not over it, so it sticks to
 * that box's edges.
 */
const rowEl = ref<HTMLElement | null>(null)
const ownScroller = ref(false)
function findScroller() {
  if (props.pinned && rowEl.value) ownScroller.value = !!scrollParent(rowEl.value, { idle: true })
}
onMounted(findScroller)
watch(() => props.pinned, findScroller, { flush: "post" })
const PIN_EDGES = computed(() => (ownScroller.value ? "top-0 bottom-0" : "top-[var(--lp-shell-top,0px)] bottom-[var(--lp-shell-bottom,0px)]"))

if (group && props.option !== undefined) {
  const unregister = group.register(props.option, () => rowEl.value, () => props.disabled)
  onBeforeUnmount(unregister)
}

const quiet = computed(() => props.selectedLook === "quiet")
const quietSelected = computed(() => quiet.value && isSelected.value)

/* The plain text's ellipsis, unless it wraps (`wrap`, lpConfig's `text`); slot content is left to lay itself out. */
const CLAMP = { 1: "lp-cut", 2: "lp-cut-2" } as const

const HEIGHT = { xs: "min-h-8 gap-2 px-2 py-1 pointer-coarse:min-h-11", sm: "min-h-11 py-1.5", md: "min-h-14 py-2", lg: "min-h-16 py-2.5" } as const

const chipTone = computed(() => {
  const look = TONES[toneOf(quietSelected.value ? "brand" : (props.iconTone ?? "neutral"))]
  return `${look.softBg} ${look.text}`
})

const ui = useUi<ObjectRowPart>(
  "objectRow",
  () => ({
    root: [
      `group/row relative flex min-w-0 ${slots.default ? "items-start" : "items-center"} ${props.size === "xs" ? "" : "gap-3 px-3"} rounded-tile transition-[background-color,box-shadow,opacity] duration-(--duration-medium) ease-[var(--ease-settle)] motion-reduce:transition-none`,
      HEIGHT[props.size],
      props.pinned ? `sticky ${PIN_EDGES.value} z-[3] shadow-[0_0_0_1px_var(--color-line),0_4px_16px_rgb(0_0_0/0.12)]` : "",
      isSelected.value && !quiet.value ? "bg-selected" : props.pinned ? "bg-surface-raised" : link.value || pressable.value ? "hover:bg-ink/[0.04]" : "",
      props.actionsWrap ? "flex-wrap" : "",
    ].join(" "),
    // Out of reach is said by the picture; the words go quiet but stay readable.
    leading: `relative flex shrink-0 items-center transition-opacity duration-(--duration-medium) motion-reduce:transition-none ${props.disabled ? "opacity-45" : ""}`,
    skeleton: `${props.size === "xs" ? "size-6" : "size-9"} ${props.icon ? "rounded-tile" : "rounded-pill"}`,
    chip: `grid ${props.size === "xs" ? "size-6" : "size-9"} place-items-center rounded-tile transition-colors duration-(--duration-medium) motion-reduce:transition-none ${chipTone.value}`,
    // The basis is what the text keeps before the actions go under it; it grows from there.
    body: `min-w-0 ${props.actionsWrap ? "flex-[1_1_min(10rem,55%)]" : "flex-1"}`,
    text: `min-w-0 ${CLAMP[props.lines]}`,
    title: `flex min-w-0 items-center gap-2 text-sm ${props.size === "xs" ? "" : "font-medium"} transition-colors duration-(--duration-medium) motion-reduce:transition-none ${props.disabled ? "text-muted" : quietSelected.value ? "text-brand" : "text-ink"}`,
    meta: "relative z-[2] inline-flex min-w-0 shrink-0 items-center gap-2",
    sub: `mt-0.5 min-w-0 text-xs text-muted ${link.value || pressable.value ? "transition-colors duration-(--duration-medium) group-hover/row:text-muted-strong motion-reduce:transition-none" : ""} ${slots.sub ? "" : CLAMP[props.lines]}`,
    content: `${props.title || slots.title || props.sub || slots.sub ? "mt-1 " : ""}whitespace-pre-line break-words text-sm text-muted-strong`,
    trailing: "flex shrink-0 flex-col items-end text-right",
    value: `text-sm font-medium tabular-nums ${props.disabled ? "text-muted" : props.valueTone ? TONES[toneOf(props.valueTone)].text : "text-ink"}`,
    valueHint: "text-xs text-muted tabular-nums",
    actions: `relative z-[2] flex items-center gap-1 ${props.actionsWrap ? "ms-auto max-w-full flex-wrap justify-end" : "shrink-0"}`,
    chevron: `flex shrink-0 items-center text-muted transition-[color,translate] duration-(--duration-fast) group-hover/row:translate-x-0.5 group-hover/row:text-ink rtl:group-hover/row:-translate-x-0.5 motion-reduce:transition-none ${slots.default ? "h-9" : ""}`,
    link: "absolute inset-0 z-[1] rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <component :is="shell" v-bind="shellProps">
  <div
    ref="rowEl"
    v-bind="rest"
    :class="rootClass"
    :data-selected="isSelected || undefined"
    :data-pinned="pinned || undefined"
    :data-lp-text="wrap === undefined ? undefined : wrap ? 'wrap' : 'cut'"
    :aria-busy="loading || undefined"
    data-lp-object-row
    data-part="root"
  >
    <PressSurface
      v-if="link || pressable"
      :link="link"
      :pressable="pressable"
      :label="label ?? title"
      :labelledby="$slots.title ? titleId : undefined"
      :external="external"
      :selected="isSelected"
      :radio="radio"
      :tabbable="!radio || (!radioOff && group!.tabStop.value === option)"
      :disabled="radio && radioOff"
      :class="ui.link"
      @select="pressed"
    />
    <div v-if="$slots.leading || icon || loading" :class="ui.leading" data-part="leading">
      <LpSkeleton v-if="loading" :class="ui.skeleton" data-part="skeleton" />
      <slot v-else name="leading">
        <span :class="ui.chip" aria-hidden="true" data-part="chip"><LpIcon :name="icon!" :size="size === 'xs' ? 14 : 17" /></span>
      </slot>
    </div>
    <div :class="ui.body" data-part="body">
      <template v-if="loading">
        <LpSkeleton class="h-4 w-40" />
        <LpSkeleton class="mt-1.5 h-3 w-24" />
      </template>
      <template v-else>
        <div v-if="title || $slots.title || $slots.meta || !$slots.default" :class="ui.title" data-part="title">
          <span :id="titleId" :class="ui.text" data-part="text"><slot name="title">{{ title }}</slot></span>
          <span v-if="$slots.meta" :class="ui.meta" data-part="meta" @click="metaClick"><slot name="meta" /></span>
        </div>
        <div v-if="sub || $slots.sub" :class="ui.sub" data-part="sub">
          <slot name="sub">{{ sub }}</slot>
        </div>
        <div v-if="$slots.default" :class="ui.content" data-part="content">
          <slot />
        </div>
      </template>
    </div>
    <div v-if="!loading && ($slots.trailing || value != null || valueHint)" :class="ui.trailing" data-part="trailing">
      <slot name="trailing">
        <span v-if="value != null" :class="ui.value" data-part="value">{{ value }}</span>
        <span v-if="valueHint" :class="ui.valueHint" data-part="valueHint">{{ valueHint }}</span>
      </slot>
    </div>
    <div v-if="$slots.actions && !loading" :class="ui.actions" data-part="actions">
      <slot name="actions" />
    </div>
    <span v-if="chevron && !loading && !radio && (link || pressable)" :class="ui.chevron" aria-hidden="true" data-part="chevron">
      <LpIcon name="lucide:chevron-right" :size="16" class="rtl:-scale-x-100" />
    </span>
  </div>
  </component>
</template>
