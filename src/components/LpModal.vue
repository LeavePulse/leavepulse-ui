<script lang="ts">
import { shallowRef, type Component } from "vue"

/*
 * The sheet a modal turns into on a narrow screen, shared by every modal and
 * loaded by the first that needs it: every app with a modal would carry vaul
 * otherwise. A load that failed leaves it empty, and the next opening asks again.
 */
const sheet = shallowRef<Component>()
const loadSheet = () => import("./modalSheet").then((module) => void (sheet.value = module.default), () => {})
/* How long an opening waits for a sheet still on its way: short enough to go unseen. */
const SHEET_WAIT_MS = 100

// The root is DialogRoot, which renders nothing of its own: the consumer's
// class and attributes go on the panel, the box the dialog actually is.
export default { inheritAttrs: false }

/** The modal's parts, for its `ui` prop, `lpConfig({ ui: { modal } })` and `[data-part]` CSS. */
export type ModalPart = "panel" | "header" | "title" | "description" | "actions" | "close" | "body" | "footer" | "aside"

/** Wording of the modal's close button. */
export type ModalLabels = {
  close: string
}
</script>

<script setup lang="ts">
import { useMediaQuery } from "../composables/useMediaQuery"
import { useSound } from "../sound/useSound"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { isElement } from "../composables/realm"
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui"
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useSlots, watch } from "vue"
import { useCloseGuard, type CloseGuard } from "../composables/useCloseGuard"
import { useGlass } from "../composables/useGlass"
import { useModelOverlayHistory, type OverlayHistoryMode } from "../composables/useOverlayHistory"
import { useLabels } from "../composables/useLpConfig"
import { useShift } from "../composables/useShift"
import { useDialogFocus, type DialogInitialFocus } from "../composables/dialogFocus"
import { DIALOG_MOTION, SCRIM_MOTION, leaveAsOne } from "./overlayMotion"
import { MODAL_MAX_HEIGHT, useModalLayer } from "./modalDepth"
import { CLOSE_ICON } from "./dropdown"
import LpIcon from "./LpIcon.vue"
import type { DraftNoticeModel } from "../composables/useFormDraft"
import LpScrollArea from "./LpScrollArea.vue"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"

/*
 * Stacking depth, so a dialog opened FROM a dialog sits above the one that
 * opened it — scrim included.
 *
 * The fixed rungs cannot express this on their own. Every modal took
 * --z-overlay for its scrim and --z-modal for its panel, so a nested pair
 * landed at exactly the heights of the outer pair: the second scrim, at 100,
 * sat UNDER the first panel at 110. It still darkened the page, which is why
 * this reads as "the blur is missing" rather than as a stacking bug — a
 * backdrop-filter only blurs what is painted beneath it, and the panel it was
 * supposed to blur was above.
 *
 * Each level adds a step, keeping the scrim one below its own panel and both
 * above everything the level beneath put on screen. The same problem, and the
 * same fix, as the lightbox's own rungs in tokens.css — only the depth here is
 * not known until a dialog finds itself inside another.
 */
const panelRef = ref<HTMLElement | null>(null)
const { claim, release, layer } = useModalLayer({ element: () => panelRef.value?.parentElement })

const LpDraftNotice = defineAsyncComponent(() => import("./LpDraftNotice.vue"))

const props = withDefaults(
  defineProps<{
    open?: boolean
    title?: string
    description?: string
    /**
     * Max content width preset. sm≈24rem … xl≈42rem, 2xl≈56rem, 3xl≈72rem,
     * full≈96vw (near-fullscreen, for dense catalogues).
     */
    size?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "full"
    /** Explicit width override (any CSS length), wins over `size`. */
    width?: string
    /**
     * Let the body fill the available height as a flex column instead of
     * scrolling itself. Use for dense dashboards that own their inner scroll
     * regions (e.g. multi-pane catalogues) — the panes scroll, not the modal.
     */
    fillBody?: boolean
    /**
     * Where the keyboard lands when the dialog opens, by the kit's one window
     * focus policy (see `DialogInitialFocus`). `"auto"` (default): a new, empty
     * form lands on its first field, a form being edited or a window that
     * shows something on the dialog itself (no ring; Tab goes to the first
     * control), a window with a declared primary action (`data-lp-primary`, a
     * submit button) on that action. `"primary"`, `"first-field"`, `"none"`
     * (the dialog itself), or a selector, element, ref or getter to name it.
     * The close button is never where it lands.
     */
    initialFocus?: DialogInitialFocus
    /**
     * @deprecated Use `initialFocus`: `"auto"` and `"none"` mean the same there
     * (`"none"` now lands on the dialog itself rather than the close button),
     * and a selector still works.
     */
    autoFocus?: "auto" | "none" | (string & {})
    /**
     * Enter in a one-line field presses the primary action, and Ctrl/Cmd+Enter
     * presses it from anywhere in the dialog, a textarea included. The primary
     * action is the element marked `data-lp-primary`, a submit button, or the
     * one filled button (solid, action, danger) in the footer. On by default;
     * a single field opts out with `data-lp-no-enter-submit`.
     */
    enterSubmits?: boolean
    /**
     * Frosted glass instead of a solid panel: the page shows through,
     * blurred, under a lighter scrim (.lp-glass-overlay, .lp-scrim--light).
     * A look, not a behaviour, so it is the app's call: unset follows
     * `provideGlass`, and without one it is off.
     */
    glass?: boolean
    /**
     * Accessible name for a dialog without a visible `title`. Rendered as a
     * visually hidden title, so assistive tech still announces what opened.
     */
    ariaLabel?: string
    /** `alertdialog` for a prompt that interrupts the user (a confirmation). */
    role?: "dialog" | "alertdialog"
    /**
     * Escape and a click on the scrim close the dialog (the default). False
     * leaves only the close button and the app's own buttons, for a step the
     * user must finish or cancel on purpose.
     */
    dismissible?: boolean
    /**
     * Something would be lost by closing: `true` asks "Discard changes?" first
     * (and warns on leaving the page), a function asks the app. Bind it to the
     * form's state, `:guard="form.dirty"`. See `useCloseGuard`.
     */
    guard?: CloseGuard
    /**
     * Browser Back closes it, and opening it adds a history entry. Unset
     * follows `provideOverlayHistory` (off without one); `"reopen"` also
     * opens it again on Forward; `false` keeps it out of history, for an
     * overlay the app already drives from its route.
     */
    history?: OverlayHistoryMode
    labels?: Partial<ModalLabels>
    /**
     * A `useFormDraft` session: its LpDraftNotice is drawn at the top of the
     * body (Restore / Discard for a waiting draft, a quiet line after one was
     * put back) and folds away when there is nothing to say.
     */
    draft?: DraftNoticeModel | null
    /** Show the close button in the header (the default). Escape and the scrim still close it unless `dismissible` is false. */
    closable?: boolean
    /** Classes for the modal's parts: panel, header, title, description, actions, close, body, footer, aside. */
    ui?: UiOverrides<ModalPart>
    /**
     * Narrower than this (px, or a breakpoint: sm 640, md 768, lg 1024) it
     * opens as a bottom LpDrawer instead, with the same title, slots, guard
     * and history: a sheet a thumb can reach and swipe away on a phone, as
     * tall as its content (LpDrawer's `fit`), or nearly the whole screen with
     * `fillBody`. The sheet loads with the first modal that asks for it; one
     * opened before it arrived stays a plain dialog until it closes.
     */
    drawerBelow?: number | "sm" | "md" | "lg"
    /**
     * Which content the body shows (a wizard's step, a section's id): a new
     * value takes the body back to its top, or the next step would open where
     * the last one was scrolled to.
     */
    scrollKey?: string | number
  }>(),
  { size: "md", initialFocus: undefined, autoFocus: undefined, enterSubmits: true, glass: undefined, dismissible: true, guard: undefined, history: undefined, closable: true },
)

const text = useLabels<ModalLabels>("modal", { close: "Close" }, () => props.labels)

const BREAKPOINTS = { sm: 640, md: 768, lg: 1024 } as const
const narrowQuery = computed(() => {
  const below = props.drawerBelow
  if (below === undefined) return "not all"
  return `(max-width: ${(typeof below === "number" ? below : BREAKPOINTS[below]) - 0.02}px)`
})
const narrow = useMediaQuery(narrowQuery.value)
/*
 * An opening keeps the form it began with. Without the sheet at hand (a slow or
 * failed load) it is the plain dialog until it closes, rather than nothing on
 * screen, or a dialog that jumps down into a sheet when the module lands.
 */
const plain = ref(false)
const asDrawer = computed(() => narrow.value && !!sheet.value && !plain.value)
const asDialog = computed(() => !narrow.value || plain.value)
let mounted = false
let waiting: ReturnType<typeof setTimeout> | undefined
onMounted(() => void nextTick(() => (mounted = true)))
onBeforeUnmount(() => clearTimeout(waiting))
watch(
  [narrow, () => !!props.open],
  ([isNarrow, open], [, wasOpen]) => {
    clearTimeout(waiting)
    if (!isNarrow || (open && !wasOpen)) plain.value = false
    if (!isNarrow || sheet.value) return
    const fallBack = () => {
      if (props.open && narrow.value && !sheet.value) plain.value = true
    }
    // Already on screen as a dialog when the window narrowed: it stays one.
    if (open && wasOpen && mounted) fallBack()
    else if (open) waiting = setTimeout(fallBack, SHEET_WAIT_MS)
    void loadSheet().then(fallBack)
  },
  { immediate: true },
)

const frosted = useGlass(() => props.glass)

const emit = defineEmits<{ (e: "update:open", value: boolean): void }>()

// Every way out (Escape, scrim, the close button, a DialogClose in the app's
// footer) arrives here as reka asking to close, and reka keeps the dialog open
// for as long as `open` stays true, so the guard can take its time asking.
const { allowClose } = useCloseGuard(() => props.guard, () => !!props.open)
async function onOpenChange(next: boolean) {
  if (next || (await allowClose())) emit("update:open", next)
}

/**
 * Close the way the dialog's own ways out do, through `guard`. For the app's
 * own "Cancel": a button that sets `open` to false itself would skip the
 * question. Handed to the default and footer slots, and exposed.
 */
function close() {
  return onOpenChange(false)
}

useModelOverlayHistory({
  mode: () => props.history,
  open: () => !!props.open,
  setOpen: (open) => emit("update:open", open),
  allowClose,
})
defineExpose({ close })

function onEscape(event: KeyboardEvent) {
  guardOutside(event)
  if (!props.dismissible) event.preventDefault()
}

// Spread rather than a plain `:aria-describedby` binding: with a description
// the key must be absent entirely so reka-ui's own generated id survives, and
// only the description-less case overrides it away.
/*
 * A click on the aside lands outside DialogContent, and reka reads anything
 * outside it as a click on the scrim — the dialog closed under the pointer the
 * moment you picked a section. The aside marks itself, and a click that starts
 * inside one keeps the dialog open. Without an aside nothing carries the
 * attribute and every click behaves exactly as before.
 */
const onInteractOutside = (event: Event) => {
  guardOutside(event)
  if (!props.dismissible) return event.preventDefault()
  const target = event.target
  if (isElement(target) && target.closest("[data-lp-modal-aside]")) {
    event.preventDefault()
  }
}

const slots = useSlots()
const describedByAttrs = computed(() => ({
  ...(props.description || slots.description ? {} : { "aria-describedby": undefined }),
  ...(props.role ? { role: props.role } : {}),
}))

const widthClass = computed(() => {
  if (props.width) return ""
  return {
    sm: "w-[min(92vw,24rem)]",
    md: "w-[min(92vw,28rem)]",
    lg: "w-[min(92vw,34rem)]",
    xl: "w-[min(92vw,42rem)]",
    "2xl": "w-[min(94vw,56rem)]",
    "3xl": "w-[min(95vw,72rem)]",
    full: "w-[96vw]",
  }[props.size]
})

// Body padding, shared by the fillBody flex path and the scroll path. Always
// inset horizontally; top only when there's no header, bottom only when there's
// no footer (header/footer own those edges).

// Dialog and aside only form a pair when something fills the slot.
const hasAside = computed(() => Boolean(slots.aside || slots.asideEnd))
// The body clips overflow and focus rings are drawn outside their control, so a
// field flush against the top edge lost its ring; pt-1 clears the ring's width.
/*
 * Claim a level as this dialog opens, give it back as it closes. `immediate`
 * matters: a dialog that starts out open has to have its rung before the first
 * paint, or its scrim lands on the default one for a frame.
 */
// As a drawer the drawer keeps the layer; the modal stays out of the stack.
watch(() => props.open && asDialog.value, (open) => (open ? claim() : release()), { immediate: true })
const sound = useSound()
// Immediate: one mounted already open (by useOverlay, behind a v-if) opens with its sound too.
watch(() => props.open, (open, was) => {
  if (open || was) sound.play(open ? "open" : "close")
}, { immediate: true })

// A dialog torn down while still open would otherwise stay on the stack, holding
// every dialog under it a step lower than it should be.
onBeforeUnmount(release)

const hasHeader = computed(() => Boolean(props.title || slots.title || slots.header))
const bodyPad = computed(() =>
  [
    "px-5",
    hasHeader.value ? "pt-1" : "pt-5",
    slots.footer ? "" : "pb-5",
  ]
    .filter(Boolean)
    .join(" "),
)

const ui = useUi<ModalPart>(
  "modal",
  () => ({
    panel: "relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-line shadow-panel",
    header: "flex shrink-0 items-start justify-between gap-4 p-5 pb-3",
    title: "text-base font-semibold text-ink",
    description: "text-sm text-muted",
    actions: "flex shrink-0 flex-wrap items-center justify-end gap-2",
    close: "group relative flex shrink-0 items-center rounded-inner p-1 any-pointer-coarse:after:absolute any-pointer-coarse:after:-inset-[9px] any-pointer-coarse:after:content-[''] text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    body: `text-sm text-ink/90 ${bodyPad.value}`,
    footer: "flex shrink-0 justify-end gap-2 p-5 pt-4",
    aside: "flex min-h-0 shrink-0 flex-col",
  }),
  () => props.ui,
)
/* The consumer's class wins over everything on the panel; other attributes land there too. */
const attrs = useAttrs()
const givenClass = useGivenClass()
const panelAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})
const panelClass = computed(() =>
  // One merge, the consumer's class last: the surface and the width used to be
  // appended outside it, and `class="w-[40rem]"` lost to them by stylesheet order.
  mergeClass(
    ui.value.panel,
    frosted.value ? (layer.value.nested ? "lp-glass-overlay lp-glass-overlay--nested" : "lp-glass-overlay") : "bg-surface-raised",
    widthClass.value,
    tweening.value ? "transition-[height] duration-fast ease-[var(--ease-emphasized)] motion-reduce:transition-none" : "",
    givenClass(),
  ),
)

/*
 * Height is content-derived, so a body that arrives late — a placeholder swapped
 * for the loaded thing — would resize the panel in a single frame, right on top
 * of the open animation. The easing is set up further down.
 *
 * The pin is always the panel's own natural height, so `max-h` still clips and
 * the body keeps `flex-1 min-h-0` — an over-tall panel hands its overflow to the
 * scroll area exactly as before. A panel whose size never moves is pinned once
 * and never transitions.
 */
const dialogFocus = useDialogFocus({
  panel: () => panelRef.value,
  container: () => panelRef.value?.parentElement,
  open: () => !!props.open && asDialog.value,
  initialFocus: () => props.initialFocus ?? props.autoFocus,
  enterSubmits: () => props.enterSubmits,
  alert: () => props.role === "alertdialog",
})

/*
 * The dialog leaves as it was, in one piece: an app that clears what it shows
 * in the same tick it closes it would otherwise leave the footer alone on
 * screen for the exit. Sync, so the copy is taken before that render lands.
 */
let restore = () => {}
watch(
  () => !!props.open,
  (open, was) => {
    if (open) {
      restore()
      restore = () => {}
    } else if (was && asDialog.value) {
      restore = leaveAsOne(panelRef.value?.parentElement)
    }
  },
  { flush: "sync" },
)
// The panel's height eases between content-derived sizes — see
// `useShift`, which owns the measure/pin/tween mechanism and is shared
// with LpShift. Gated on `open`, because the panel is portalled and remounts
// on every open: a remount must measure afresh rather than ease in from the
// size the previous incarnation happened to hold.
const {
  el: sizedEl,
  tweening,
  resizing,
} = useShift({ axis: "height", enabled: () => props.open })

watch(
  () => (props.open ? panelRef.value : null),
  (panel) => {
    sizedEl.value = panel
  },
  { flush: "post" },
)

const scrollBody = ref<{ viewportEl: HTMLElement | null } | null>(null)
watch(() => props.scrollKey, () => scrollBody.value?.viewportEl?.scrollTo({ top: 0, behavior: "instant" }), { flush: "post" })

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard({ windowBar: true })
// Template:
// On a narrow screen with drawerBelow: the same content as a bottom sheet.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <component :is="sheet" v-if="asDrawer" :modal="props" v-bind="$attrs" @update:open="(v: boolean) => emit('update:open', v)">
    <template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope" /></template>
  </component>
  <DialogRoot v-else-if="asDialog" :open="open" @update:open="onOpenChange">
    <DialogPortal :to="portalTo">
      <DialogOverlay
        :class="[SCRIM_MOTION, { 'lp-scrim--light': frosted, 'lp-scrim--nested': layer.nested, 'lp-scrim--covered': layer.covered }]"
        class="lp-scrim fixed inset-0"
        :style="{ zIndex: layer.scrim }"
      />
      <!-- Centred by a full-screen flex wrapper rather than by translating the
           panel off its own centre. With `top:50% / -translate-y-1/2` the panel
           is pinned by its MIDDLE, so every height change — content arriving,
           an image loading, a list filling in — moved it up and down by half
           the difference, and while the open animation was still running that
           read as a stutter. Anchoring the wrapper instead means the panel only
           grows downward and the animation has nothing to fight.
           `pointer-events-none` lets clicks through to the overlay behind it.

           The panel keeps its OWN max-height rather than inheriting one from
           this wrapper: `max-h-full` on a centred flex child resolves against a
           box it is free to overflow, so a tall body stopped handing its
           overflow to the scroll area below and simply ran off-screen. -->
      <!-- A companion panel standing OUTSIDE the dialog, in the same centring
           row: a section list, a preview, a picker. Inside, it would take the
           width the body already wants; measured against the viewport it would
           have to be re-measured on every resize.

           The row keeps `items-center` until something fills the slot, so a
           dialog without one centres exactly as it always has. With an aside
           the two align to the top of the row instead, and because the row
           collapses to its content the taller of the pair sets that top edge —
           so the aside may be shorter than the dialog, and the dialog is never
           shorter than the aside. Neither is stretched: `stretch` here would
           pull every dialog to the full height of its own ceiling.

           Height, width, the gap to the dialog and whether it appears at all
           are the caller's, and deliberately so: a utility class written in
           this file is not in the consuming app's Tailwind scan and would never
           be generated. The gap in particular has to go with the aside — kept
           here, it survives an aside hidden at a breakpoint this file knows
           nothing about, and pushes the dialog off centre by its own width. -->
      <!-- The row is in the page while the dialog is closed too, and a window
           opening beside it hides every other element from assistive tech, this
           one included: opened next, the dialog stood inside a hidden element.
           What hides the others passes over live regions, and "off" is a live
           region that announces nothing. -->
      <div
        class="fixed inset-x-0 top-(--lp-window-top) bottom-0 flex items-center justify-center pointer-events-none"
        :aria-live="open ? undefined : 'off'"
        :style="{ zIndex: layer.panel }"
      >
      <!-- The dialog and its asides stand in one row, and that row IS the
           DialogContent. An aside rendered as a sibling of DialogContent sat
           outside the modal: reka marks everything outside aria-hidden and traps
           focus inside, so a section list beside the dialog could be neither
           tabbed to nor read by a screen reader. Inside DialogContent it belongs
           to the dialog, while the visible card is the inner panel, so nothing
           moves on screen.
           `items-start`: the row collapses to the taller of the two, both hang
           from its top edge, and neither is stretched. Without a description
           reka-ui warns on every open, and the opt-out it checks for is an
           ABSENT `aria-describedby`; a caller that passes a description keeps
           the link to DialogDescription. -->
      <DialogContent
        class="pointer-events-auto flex min-h-0 max-w-[calc(100vw-1rem)] items-start outline-none"
        :class="DIALOG_MOTION"
        :style="{ maxHeight: MODAL_MAX_HEIGHT }"
        v-bind="describedByAttrs"
        @open-auto-focus="dialogFocus.onOpenAutoFocus"
        @close-auto-focus="dialogFocus.onCloseAutoFocus"
        @keydown="dialogFocus.onKeydown"
        @interact-outside="onInteractOutside"
        @pointer-down-outside="onInteractOutside"
        @escape-key-down="onEscape"
      >
      <aside
        v-if="$slots.aside"
        data-lp-modal-aside
        data-part="aside"
        :class="ui.aside"
      >
        <slot name="aside" />
      </aside>
      <div
        ref="panelRef"
        v-bind="panelAttrs"
        data-lp-modal
        data-part="panel"
        :class="panelClass"
        :style="[{ maxHeight: MODAL_MAX_HEIGHT, ...(width ? { width } : {}), ...(hasAside ? { alignSelf: 'stretch' } : {}) }, attrs.style as never]"
      >
        <DialogTitle v-if="!(title || $slots.title) && ariaLabel" class="sr-only">
          {{ ariaLabel }}
        </DialogTitle>
        <header v-if="hasHeader" :class="ui.header" data-part="header">
          <!-- #header replaces the title block (and keeps the actions and the
               close button beside it); it must still name the dialog, so it
               gets the DialogTitle to put its heading in. -->
          <slot name="header" :close="close" :title-component="DialogTitle" :description-component="DialogDescription">
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <DialogTitle :class="ui.title" data-part="title">
              <slot name="title">{{ title }}</slot>
            </DialogTitle>
            <DialogDescription v-if="description || $slots.description" :class="ui.description" data-part="description">
              <slot name="description">{{ description }}</slot>
            </DialogDescription>
          </div>
          </slot>
          <!-- Controls that act on the whole dialog (a period, a filter) sit
               beside the close button, not inside the title: the title is a
               heading, and a button in it would be read out as part of it. -->
          <div v-if="$slots.actions" :class="ui.actions" data-part="actions">
            <slot name="actions" />
          </div>
          <!-- Marked so the focus policy never lands on it: it is first in the
               DOM and last in usefulness. Still reachable by Tab and Escape. -->
          <DialogClose
            v-if="closable"
            data-lp-dialog-close
            data-part="close"
            :class="ui.close"
            :aria-label="text.close"
          >
            <LpIcon
              name="lucide:x"
              :size="18"
              :class="CLOSE_ICON"
            />
          </DialogClose>
        </header>

        <!-- fillBody: a plain flex column that owns its own inner scroll regions.
             Otherwise the body scrolls itself via LpScrollArea's overlay bar. -->
        <div
          v-if="fillBody"
          :class="mergeClass('flex min-h-0 flex-1 flex-col overflow-hidden', ui.body)"
          data-part="body"
        >
          <LpDraftNotice v-if="draft" :draft="draft" class="shrink-0" /><slot :close="close" />
        </div>
        <!-- While the panel is still growing it is briefly shorter than the body
             it already holds, so the scroll area raises a bar for an overflow
             that resolves itself as the transition lands. Hiding just the bar
             for the length of the tween leaves scrolling itself untouched. -->
        <LpScrollArea
          v-else
          ref="scrollBody"
          class="min-h-0 flex-1 text-sm text-ink/90"
          :class="resizing ? '[&_[data-scrollbarimpl]]:invisible' : ''"
        >
          <div :class="ui.body" data-part="body"><LpDraftNotice v-if="draft" :draft="draft" class="shrink-0" /><slot :close="close" /></div>
        </LpScrollArea>

        <footer v-if="$slots.footer" :class="ui.footer" data-part="footer">
          <slot name="footer" :close="close" />
        </footer>
      </div>
      <aside
        v-if="$slots.asideEnd"
        data-lp-modal-aside
        data-part="aside"
        :class="ui.aside"
      >
        <slot name="asideEnd" />
      </aside>
      </DialogContent>
      </div>
    </DialogPortal>
  </DialogRoot>
</template>
