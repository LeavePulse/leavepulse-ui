<script setup lang="ts">
import { useMenuPalette, type PaletteControlOptions } from "../composables/usePaletteCommands"
/*
 * Right-click context menu (reka ContextMenu). Same items as LpDropdownMenu,
 * drawn by the same renderer: nested submenus (`children`), tick-box items and
 * shortcut hints (drawn with LpKeys, so they follow the keyboard). The
 * trigger is whatever you put in the default slot — right-clicking it (or
 * long-press on touch) opens the menu at the pointer. Shares the floating-panel
 * surface + option-row look with the rest of the kit via dropdown.ts.
 * Shift+right-click skips it and shows the browser's own menu (spell-check
 * suggestions in a field, "Inspect"); Shift+F10 and the menu key open it.
 */
import { ContextMenuRoot, ContextMenuTrigger } from "reka-ui"
import { computed, defineAsyncComponent, onMounted, ref } from "vue"
import { hints } from "../composables/useHints"
import { HINT_SIGNALS, noteContextTarget } from "../composables/hintSignals"
import { useUi, type UiOverrides } from "../composables/useUi"
import { PANEL_FIT, POPOVER_PANEL } from "./dropdown"
import { usePortalTarget, useView, viewDocument, viewWindow } from "../composables/useView"
import { fromTouch, wantsNativeMenu, watchPresses } from "../composables/menuRoot"
import { MENU_CLAIM_EVENT } from "../composables/dragPress"
import { isNode } from "../composables/realm"

/** The menu's parts, for its `ui` prop, `lpConfig({ ui: { contextMenu } })` and `[data-part]` CSS. */
export type ContextMenuPart = "panel" | "item"

export interface ContextMenuItemDef {
  label: string
  icon?: string
  /**
   * Right-aligned hint, written as LpKeys reads it: "Ctrl+C" (shown as ⌘C on
   * an Apple keyboard), "Shift+Del", "G I".
   */
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  /**
   * A quieter second line under the label: a server's state, a plan's price,
   * what the action does. It describes the item to a screen reader, and gives
   * way to `disabledReason` when that is set. For plain items.
   */
  description?: string
  /**
   * Why the item cannot be chosen now ("The server is already running"):
   * it turns the item off and is written under its label in a muted line,
   * which stays readable while the label dims, and describes the item.
   * For plain items.
   */
  disabledReason?: string
  separatorBefore?: boolean
  onSelect?: () => void
  /** Nested submenu, to any depth. When present, onSelect is ignored. */
  children?: ContextMenuItemDef[]
  /**
   * Renders as a tick-box rather than a plain item, and the menu stays open on
   * select. For the lists where the point is to set several at once — which
   * columns to show, which values to filter by — and closing after each one
   * would mean reopening the menu for every tick.
   */
  checked?: boolean
  /**
   * One choice among its neighbours (sort by, density, view): ticked when it
   * is the one in force, and picking it closes the menu, since there is
   * nothing else to set. Announced as a radio item. `checked` wins when both
   * are given.
   */
  selected?: boolean
  /**
   * A colour shown as a dot where the icon goes: a pick of a colour reads by
   * its colour, not by its name. Any CSS colour, theme tokens included.
   */
  swatch?: string
  /**
   * Style on the label, so a choice can show itself: a font picker writes each
   * font's name in that font. Kept to the label, the row stays the kit's row.
   */
  labelStyle?: Record<string, string>
  /**
   * More words the item answers to in a menu's search, never shown: other
   * names, an id, synonyms. Matched as its label is.
   */
  keywords?: readonly string[]
  /**
   * A search field at the top of this item's submenu, its placeholder (or
   * `true` for the menu scope's "Search"): typing narrows the children by
   * their labels and `keywords`. For a submenu too long to scan (a filter
   * with a few hundred options).
   */
  search?: boolean | string
}

const props = withDefaults(defineProps<{
  palette?: PaletteControlOptions
  items: ContextMenuItemDef[]
  /**
   * Keep the reka menu mounted even while `items` is momentarily empty. Use when
   * the items are resolved on the right-click itself (e.g. a list that figures
   * out which row was clicked): without this the trigger would still be in
   * native-menu mode on that first click and swallow it.
   */
  always?: boolean
  /**
   * What the menu acts on, shown as a heading above the items: the row's name
   * in a list of similar rows, so the user sees which one the right-click hit.
   * Also names the menu for assistive tech.
   */
  title?: string
  /** A muted second line under `title`, e.g. a version or a path. */
  subtitle?: string
  /** An icon beside the title, or `titleImage` for a picture (an avatar, a logo). */
  titleIcon?: string
  titleImage?: string
  /** Classes for the parts: panel, item. */
  ui?: UiOverrides<ContextMenuPart>
  /**
   * Do not count this element as "has a right-click menu" for hint tips: for
   * menus that only hold generic items (a whole table without row actions).
   */
  noHint?: boolean
  /**
   * Open on a long press of a finger or a pen. Off for a text field, where a
   * long press is how text is selected and the browser's own menu (paste,
   * look up, spell-check) is what a phone should show.
   */
  touch?: boolean
}>(), { palette: undefined, touch: true })

// Whether the menu is open, for a caller that has to react to it: a hover
// card on the same element closes while its menu is up.
const emit = defineEmits<{ "update:open": [open: boolean] }>()

// With no items the trigger is disabled, so the element keeps the browser's
// native context menu. Lets callers wrap unconditionally and pass [] to opt out
// per element. `always` overrides this so a late-populated menu is ready on the
// very first click.
const enabled = computed(() => props.always || props.items.length > 0)
const hinted = computed(() => enabled.value && !props.noHint)

const ui = useUi<ContextMenuPart>(
  "contextMenu",
  () => ({ panel: `${POPOVER_PANEL} ${PANEL_FIT} z-(--z-popover) min-w-48 p-1 outline-none`, item: "" }),
  () => props.ui,
)
const PANEL = computed(() => ui.value.panel)

// A menu opened over a text field takes focus, and on close reka hands it to the
// trigger, so the caret and the selection the user right-clicked are gone — the
// next keystroke goes nowhere. Hand focus back to the field instead, with its
// selection if the menu action left the text as it was.
type TextField = HTMLInputElement | HTMLTextAreaElement
type SelectionDirection = TextField["selectionDirection"]
const SELECTABLE = new Set(["text", "search", "url", "tel", "password"])
const view = useView()
let field: { el: TextField; value: string; start: number; end: number; direction: SelectionDirection } | null = null

/*
 * Shift+right-click is the browser's own menu, kit-wide: a text field's
 * spell-check suggestions and the page's "Inspect" stay one gesture away.
 * So is a long press on a menu that opts out of touch. Stopped here, at the
 * trigger, so neither reka nor an app that silences the native menu on its
 * window hears of it.
 */
function passToBrowser(event: MouseEvent): boolean {
  return wantsNativeMenu(event) || (!props.touch && fromTouch(event))
}

/*
 * The panel (floating content, focus trap, items) is loaded the first time a
 * menu is asked for, and fetching starts on the right-click itself, a tick
 * before reka opens the menu: a closed menu costs a page only its trigger.
 */
const loadPanel = () => import("./ContextMenuPanel.vue")
const ContextMenuPanel = defineAsyncComponent(loadPanel)

function onContextCapture(event: MouseEvent) {
  if (enabled.value) void loadPanel()
  if (enabled.value && passToBrowser(event)) {
    event.stopImmediatePropagation()
    field = null
    return
  }
  rememberField()
}

function rememberField() {
  // No menu will open, so nothing would ever hand this reference back.
  if (!enabled.value) {
    field = null
    return
  }
  const el = viewDocument(view.value).activeElement
  const text =
    el?.tagName === "TEXTAREA" || (el?.tagName === "INPUT" && SELECTABLE.has((el as HTMLInputElement).type))
  field = text
    ? { el: el as TextField, value: (el as TextField).value, start: (el as TextField).selectionStart ?? 0, end: (el as TextField).selectionEnd ?? 0, direction: (el as TextField).selectionDirection }
    : null
}

// A menu a tour opens (openContextMenu dispatches an untrusted event) is not
// the user's habit, so it must not switch off the right-click tip.
let synthetic = false

/*
 * A right-click the menu answers goes no further than its trigger. reka opens
 * the menu a tick later, and only if nothing has called preventDefault by then;
 * an app that silences the browser's own menu with a window listener (most
 * desktop shells do) got there first, so the menu never opened while a long
 * press, which reka times itself, still did. reka cancels the native menu on
 * its own once it opens.
 */
function keepContextMenu(event: Event) {
  synthetic = !event.isTrusted
  if (enabled.value) event.stopPropagation()
}

/*
 * The panel mounts the first time the menu opens, and stays for the close to
 * play. A closed menu is only its trigger: in a list of a thousand rows with a
 * menu each, a portal, a teleport and a panel waiting under every row were
 * most of what mounting a row cost.
 */
const everOpened = ref(false)

const trigger = ref<{ $el?: unknown } | null>(null)
function opened(open: boolean) {
  const host = trigger.value?.$el
  if (open && isNode(host)) host.dispatchEvent(new CustomEvent(MENU_CLAIM_EVENT, { bubbles: true }))
  if (open) everOpened.value = true
  if (open && !synthetic) hints.use(HINT_SIGNALS.contextMenu)
  synthetic = false
  emit("update:open", open)
}

/*
 * One click is one signal, however many hinted menus it sits inside. And where
 * the menu is really the rows' (a table marks them data-lp-context-row), only
 * a click on a row counts: a header or the pager has nothing on right click.
 */
const counted = new WeakSet<Event>()

function leftClick(event: MouseEvent) {
  if (!hinted.value || counted.has(event)) return
  const el = event.currentTarget as Element
  const row = (event.target as Element).closest?.("[data-lp-context-row]")
  if (!row && el.querySelector("[data-lp-context-row]")) return
  counted.add(event)
  hints.use(HINT_SIGNALS.contextTarget)
  noteContextTarget(row ?? el)
}

function returnFocus(event: Event) {
  const saved = field
  field = null
  if (!saved || !saved.el.isConnected) return
  // A field the action hid or disabled refuses focus: reka then keeps its own
  // fallback to the trigger, so focus does not fall to the body.
  saved.el.focus()
  if (saved.el.ownerDocument.activeElement !== saved.el) return
  event.preventDefault()
  if (saved.el.value === saved.value) saved.el.setSelectionRange(saved.start, saved.end, saved.direction ?? undefined)
}

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()

useMenuPalette(props)
// A finger held on text starts the system's selection before reka's long-press
// timer runs out, so on a touch screen the held element did either thing at
// random. Where the menu opens on a hold, the element gives up selection.
const coarse = ref(false)
onMounted(() => {
  const win = viewWindow(view.value)
  watchPresses(win)
  coarse.value = win.matchMedia("(any-pointer: coarse)").matches
})
const HOLD_STYLE = { WebkitUserSelect: "none", userSelect: "none" } as const
const triggerStyle = computed(() => (!props.touch ? TOUCH_DEFAULT : coarse.value && enabled.value ? HOLD_STYLE : undefined))
// reka opens on a long press by its own timer; a menu off for touch never lets it run out.
const NEVER_MS = 2 ** 31 - 1
// reka turns off the long-press callout on its trigger, and the style is inherited: a field inside would lose the phone's copy and paste.
const TOUCH_DEFAULT = { WebkitTouchCallout: "default" }

// Several roots (trigger and portal), so Vue cannot hand attributes on by
// itself and dropped them: a trigger wrapped around this one from outside (an
// LpPopover's, as-child) lost its id, ARIA state and click, and its popover
// never opened. They go to the trigger, which merges them onto the slot's element.
defineOptions({ inheritAttrs: false })
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// One tree whether or not there are items: swapping between a bare slot and
// the reka trigger remounted the wrapped content whenever items arrived
// late, losing its state and focus. A disabled trigger leaves the browser's
// own menu in place.
</script>

<template>
  <ContextMenuRoot :press-open-delay="touch ? undefined : NEVER_MS" @update:open="opened">
    <ContextMenuTrigger
      ref="trigger"
      as-child
      v-bind="$attrs"
      :style="triggerStyle"
      :data-lp-hold-menu="coarse && touch && enabled ? '' : undefined"
      :disabled="!enabled"
      :data-lp-context-menu="hinted ? '' : undefined"
      :data-lp-context-trigger="enabled ? '' : undefined"
      @click.capture="leftClick"
      @contextmenu.capture="onContextCapture"
      @contextmenu="keepContextMenu"
    >
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPanel
      v-if="everOpened && items.length"
      :to="portalTo"
      :items="items"
      :panel="PANEL"
      :item-class="ui.item || undefined"
      :title="title"
      :subtitle="subtitle"
      :title-icon="titleIcon"
      :title-image="titleImage"
      @close-auto-focus="returnFocus"
    >
      <template v-if="$slots.header" #header><slot name="header" /></template>
      <template v-if="$slots.item" #item="slotProps"><slot name="item" v-bind="slotProps" /></template>
      <template v-if="$slots.footer" #footer><slot name="footer" /></template>
    </ContextMenuPanel>
  </ContextMenuRoot>
</template>
