<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended,
// so `class="h-12"` or `class="px-6"` beats the size's defaults.
export default { inheritAttrs: false }

/** Wording of the button's menu group. */
export type ButtonLabels = {
  group: string
  /** Shown on an armed `confirm` button, in place of its label. */
  confirm: string
  /** Said to a screen reader when a `confirm` button is armed. */
  confirmAgain: string
  /** The tooltip of a `confirm="hold"` button, and what a plain click on it is told. */
  confirmHold: string
  /** Said when an `action` finished (with `feedback`). */
  done: string
  /** Said when an `action` failed (with `feedback`). */
  failed: string
}
</script>

<script setup lang="ts">
import { useUi, type UiOverrides } from "../composables/useUi"
import LpLiveRegion from "./LpLiveRegion.vue"
import { useSound } from "../sound/useSound"
import { isElement, isHTMLElement, usePortalTarget } from "../composables/useView"
import { useOptionalPaletteAction } from "../composables/paletteAction"
import type { PaletteControlOptions } from "../composables/usePaletteCommands"
import { tv, type VariantProps } from "tailwind-variants"
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, onUpdated, ref, useAttrs, useSlots, watch, mergeProps, type Component, type ComponentPublicInstance } from "vue"
import { HINT_SIGNALS, noteHotkeyTarget, reportHintUse } from "../composables/hintSignals"
import { appleModifierLabel, parseCombo, useAppleKeyboard, useHotkeys } from "../composables/useHotkeys"
import { useLabels, useLinkComponent, useLpConfig } from "../composables/useLpConfig"
import { useActionFailure } from "../composables/actionFailure"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useConfirmPress, type ConfirmPressMode } from "../composables/confirmPress"
import LpLoader from "./LpLoader.vue"
import LpIcon from "./LpIcon.vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { resolveLink, type LinkTarget } from "./link"

/*
 * The danger tone's text: the colour mixed 60/40 with ink, as a danger chip's
 * (tone.ts). The bare colour on a light theme's surface reads under 4.5:1.
 * Spelled out whole, hover forms too: Tailwind finds classes in the source text.
 */
const DANGER_TEXT = "text-[color-mix(in_oklab,var(--color-danger)_60%,var(--color-ink))]"
const DANGER_TEXT_HOVER = "hover:text-[color-mix(in_oklab,var(--color-danger)_60%,var(--color-ink))]"
const BRAND_TEXT = "text-[color-mix(in_oklab,var(--color-brand)_60%,var(--color-ink))]"
const BRAND_TEXT_HOVER = "hover:text-[color-mix(in_oklab,var(--color-brand)_60%,var(--color-ink))]"
const SUNK = "shadow-[inset_0_2px_6px_rgb(0_0_0/0.28)]"

const button = tv({
  base: [
    "lp-tap inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold",
    // Colours on a quick ease, the press on a spring (lp-press): it dips on click and springs back past rest on release.
    "rounded-control lp-press",
    "active:scale-[0.97] motion-reduce:active:scale-100",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring",
    "disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55",
  ],
  variants: {
    variant: {
      solid: "bg-brand text-ink-inverse hover:bg-brand-hover",
      action:
        "bg-action text-ink-inverse shadow-[0_14px_28px_color-mix(in_srgb,var(--color-action)_24%,transparent)] hover:bg-action-hover",
      outline: "border border-line-strong text-ink hover:border-brand hover:bg-ink/[0.04]",
      // raised surface tile with a border — a visible, neutral filled button
      soft: "border border-line bg-surface-raised/80 text-ink hover:border-line-strong hover:bg-surface-soft",
      ghost: "text-ink hover:bg-ink/[0.06]",
      muted: "text-muted hover:bg-ink/[0.04] hover:text-ink",
      // high-contrast light fill (e.g. a "download" CTA on a dark hero). The
      // text is a fixed dark tone: `ink-inverse` is light in light themes,
      // which made this white on white there.
      light: "border border-black/10 bg-white text-[#0b1210] hover:bg-white/90",
      danger: "bg-danger text-ink-inverse hover:bg-danger-hover",
      // Text that acts: a "Retry" or "or by link" inside a sentence. A button, read and pressed as one, drawn as a link.
      link: "h-auto min-h-0 gap-1 rounded-[3px] px-0 py-0 align-baseline font-medium text-brand underline-offset-2 hover:text-brand-hover hover:underline active:scale-100",
    },
    size: {
      xs: "h-8 px-2.5 text-xs",
      sm: "h-(--size-control-sm) px-3 text-xs",
      md: "h-(--size-control-md) px-4 text-sm",
      lg: "h-(--size-control-lg) px-5 text-sm",
    },
    block: { true: "w-full" },
    // icon-only square button — equal sides, no horizontal padding
    square: { true: "aspect-square p-0" },
    // soft elevation glow keyed to the variant's colour
    glow: { true: "" },
    // busy: the label fades out in place (no width jump) and a spinner sits on top
    loading: { true: "relative cursor-progress !text-transparent hover:!text-transparent" },
    // confirmed on the button itself: room for the hold fill, and a finger held
    // on it is not a text selection or the system's long-press menu.
    confirm: { true: "relative isolate overflow-hidden touch-manipulation select-none [-webkit-touch-callout:none]" },
    // armed: the label gives way to "Confirm?" in place, like the busy label does.
    armed: { true: "!text-transparent hover:!text-transparent ring-2 ring-ring/60" },
    // What the button means, on the quiet variants: a delete that need not shout. Painted by the compounds below.
    tone: { neutral: "", danger: "focus-visible:ring-danger/70" },
    // A toggle that is on. Painted per variant by the compounds below.
    pressed: { true: "" },
  },
  compoundVariants: [
    // A link takes the size's text, not its height or padding.
    { variant: "link", size: ["xs", "sm", "md", "lg"], class: "h-auto px-0" },
    { variant: "link", tone: "danger", class: [DANGER_TEXT, DANGER_TEXT_HOVER] },
    { variant: "link", pressed: true, class: "underline" },
    { square: true, size: "xs", class: "size-8" },
    { square: true, size: "sm", class: "size-(--size-control-sm)" },
    { square: true, size: "md", class: "size-(--size-control-md)" },
    { square: true, size: "lg", class: "size-(--size-control-lg)" },
    {
      glow: true,
      variant: "solid",
      class:
        "shadow-[0_8px_22px_color-mix(in_srgb,var(--color-brand)_28%,transparent)] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--color-brand)_36%,transparent)]",
    },
    {
      glow: true,
      variant: "danger",
      class:
        "shadow-[0_8px_22px_color-mix(in_srgb,var(--color-danger)_28%,transparent)] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--color-danger)_36%,transparent)]",
    },
    {
      glow: true,
      variant: "light",
      class:
        "shadow-[0_8px_18px_color-mix(in_srgb,var(--color-ink)_20%,transparent)] hover:shadow-[0_12px_24px_color-mix(in_srgb,var(--color-ink)_30%,transparent)]",
    },
    // tone="danger": solid is the danger button itself; the quiet variants keep their shape and take the colour.
    { tone: "danger", variant: "solid", class: "bg-danger text-ink-inverse hover:bg-danger-hover" },
    {
      tone: "danger",
      variant: "solid",
      glow: true,
      class:
        "shadow-[0_8px_22px_color-mix(in_srgb,var(--color-danger)_28%,transparent)] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--color-danger)_36%,transparent)]",
    },
    { tone: "danger", variant: "ghost", class: [DANGER_TEXT, "hover:bg-danger-soft"] },
    { tone: "danger", variant: "muted", class: ["text-muted hover:bg-danger-soft", DANGER_TEXT_HOVER] },
    { tone: "danger", variant: "outline", class: ["border-danger/45 hover:border-danger hover:bg-danger-soft", DANGER_TEXT] },
    { tone: "danger", variant: "soft", class: ["border-danger/30 bg-danger/10 hover:border-danger/60 hover:bg-danger-soft", DANGER_TEXT] },
    // pressed: the filled variants sink in; the quiet ones fill with the tone and keep it on hover.
    { pressed: true, variant: ["solid", "action", "danger", "light"], class: SUNK },
    { pressed: true, variant: "solid", class: "bg-brand-hover" },
    { pressed: true, variant: "solid", tone: "danger", class: "bg-danger-hover" },
    { pressed: true, variant: "action", class: "bg-action-hover" },
    { pressed: true, variant: "danger", class: "bg-danger-hover" },
    { pressed: true, variant: "light", class: "bg-white/85" },
    { pressed: true, tone: "neutral", variant: ["ghost", "muted"], class: ["bg-brand-soft hover:bg-brand/20", BRAND_TEXT, BRAND_TEXT_HOVER] },
    { pressed: true, tone: "neutral", variant: "outline", class: ["border-brand bg-brand-soft hover:border-brand hover:bg-brand/20", BRAND_TEXT] },
    { pressed: true, tone: "neutral", variant: "soft", class: ["border-brand/60 bg-brand-soft hover:border-brand hover:bg-brand/20", BRAND_TEXT] },
    { pressed: true, tone: "danger", variant: ["ghost", "muted"], class: ["bg-danger-soft hover:bg-danger/20", DANGER_TEXT, DANGER_TEXT_HOVER] },
    { pressed: true, tone: "danger", variant: "outline", class: "border-danger bg-danger-soft hover:bg-danger/20" },
    { pressed: true, tone: "danger", variant: "soft", class: "border-danger/70 bg-danger-soft hover:border-danger hover:bg-danger/20" },
  ],
  defaultVariants: { variant: "solid", size: "md", tone: "neutral" },
})

type ButtonVariants = VariantProps<typeof button>

const props = withDefaults(
  defineProps<{
    palette?: PaletteControlOptions
    /**
     * The look. `link` draws the button as a text link (brand text, an
     * underline on hover, no height or padding of its own) while it stays a
     * button: an action inside a sentence ("Retry", "or by link"). A link that
     * goes somewhere is LpLink.
     */
    variant?: ButtonVariants["variant"]
    /**
     * What the button means. `danger` keeps the variant's shape and paints it
     * in the danger colour: a quiet delete as `ghost`, `muted` (grey until
     * hovered), `outline` or `soft`, without the weight of the solid
     * `variant="danger"` (which `solid` with this tone is). `action`, `danger`
     * and `light` ignore it. The root carries `data-tone`, so `ui.root` and a
     * look can restyle a tone (`data-[tone=danger]:…`).
     */
    tone?: "neutral" | "danger"
    /**
     * A toggle button: true is on, false is off. Sets `aria-pressed` and draws
     * the on state for the variant (a quiet variant fills with the brand or
     * danger tint, a filled one sinks in), easing between the two. Leave it
     * out for a button that is not a toggle. `aria-pressed:` reaches the on
     * state from `ui.root` and a look.
     */
    pressed?: boolean
    size?: ButtonVariants["size"]
    /**
     * An Iconify name drawn before the label. With no label (no slot) the
     * button is icon-only and square; give it an `aria-label`.
     */
    icon?: string
    /** An Iconify name drawn after the label: the way a step goes ("Next →") or that a link leaves the page. */
    iconEnd?: string
    block?: boolean
    square?: boolean
    glow?: boolean
    /**
     * Root element/component. Defaults to a native <button>, or a link when
     * `to`/`href` is set (the link component from provideLpConfig for internal
     * targets). Pass a component or "a" to override. A component must render
     * one interactive root element and pass attributes to it: `disabled` here
     * is `aria-disabled` plus a blocked click on that root, the hotkey clicks
     * it, and a fragment root has neither. A component that handles keys
     * itself has to honour `aria-disabled` on its own.
     */
    as?: string | Component
    /** Router destination: renders the configured link component. */
    to?: LinkTarget
    /** Link URL: renders an anchor (or the link component for internal paths). */
    href?: string
    type?: "button" | "submit" | "reset"
    disabled?: boolean
    /**
     * Busy state: blocks clicks like `disabled` without dimming, fades the label out
     * in place and shows a spinner over it, so the width never jumps. Sets `aria-busy`.
     */
    loading?: boolean
    /**
     * Work the click starts. While it runs the button shows `loading` and
     * ignores further clicks; a failure is reported as an error toast with
     * the error's details, unless the app listens to `error` itself. The
     * state the work was for (a form, a switch) is the app's to roll back.
     * `@click` still fires at once and says nothing of the result: `done` and
     * `error` report how the work ended.
     */
    action?: () => unknown
    /**
     * A key that presses the button: "Ctrl+S", "Shift+N", "F2". It works
     * wherever the button is on screen and not covered by a dialog, appears
     * in the key reference (F1) and the tooltip, and counts toward
     * `hotkeyTip()` for people who keep clicking instead.
     */
    hotkey?: string
    /** The key reference's section for `hotkey`. */
    hotkeyGroup?: string
    /**
     * Confirm on the button itself, for a delete or a reset that a dialog
     * would make heavy. `again`: the first press turns the label into
     * "Confirm?" (an icon-only button's icon into a tick) and the second within `confirmTimeout` goes through. `hold`:
     * the press is held for `holdMs` while a fill crosses the button (Space or
     * Enter held work too); a plain click nudges and says to hold in a small bubble over the button, and the
     * `hotkey` confirms the `again` way. Only the confirmed press reaches
     * `@click`, `action`, a link or a form submit.
     */
    confirm?: ConfirmPressMode
    /**
     * What an armed `confirm="again"` button says instead of "Confirm?": the
     * question itself ("Buy for 350?"), so a small purchase stays inline.
     */
    confirmLabel?: string
    /** How long `confirm="hold"` takes, ms. */
    holdMs?: number
    /** How long an armed `confirm` waits for the second press, ms. */
    confirmTimeout?: number
    labels?: Partial<ButtonLabels>
    /**
     * Classes for the button's root and its `icon` / `iconEnd`, over the kit's
     * (and a look's: pill buttons, see `useUi`). The icons take the button's
     * text colour, the tone included, unless `ui.icon` gives them their own.
     */
    ui?: UiOverrides<"root" | "icon">
    /**
     * After an `action`, the button says how it went before going back to its
     * label: a tick when it worked, a cross and a shake when it failed (the
     * error toast still comes). On by default; false for an action whose
     * result shows elsewhere at once (a dialog that closes, a page that changes).
     */
    feedback?: boolean
  }>(),
  { palette: undefined, pressed: undefined, type: "button", holdMs: 1000, confirmTimeout: 3000, feedback: true },
)

const emit = defineEmits<{
  /** The `action` finished. */
  (e: "done", value: unknown): void
  /** The `action` failed. Listening turns the kit's own error toast off. */
  (e: "error", error: unknown): void
}>()

const labels = useLabels<ButtonLabels>(
  "button",
  {
    group: "Actions",
    confirm: "Confirm?",
    confirmAgain: "Press again to confirm",
    confirmHold: "Press and hold to confirm",
    done: "Done",
    failed: "Failed",
  },
  () => props.labels,
)
const attrs = useAttrs()
const fail = useActionFailure(emit)

const running = ref(false)
const busy = computed(() => props.loading || running.value)

/* How the last action ended, shown on the button for a moment. */
const outcome = ref<"done" | "failed" | null>(null)
let outcomeTimer: ReturnType<typeof setTimeout> | undefined
function show(result: "done" | "failed") {
  if (!props.feedback) return
  clearTimeout(outcomeTimer)
  outcome.value = result
  // The tick is heard with it; a failure is heard through useActionFailure (its toast, or the error event).
  if (result === "done") sound.play("done")
  outcomeTimer = setTimeout(() => (outcome.value = null), result === "done" ? 1100 : 1400)
  const el = rootEl()
  if (result === "failed" && el && !prefersReducedMotion(el.ownerDocument.defaultView ?? undefined)) {
    el.animate(
      [{ translate: "0" }, { translate: "-4px" }, { translate: "4px" }, { translate: "-3px" }, { translate: "2px" }, { translate: "0" }],
      { duration: durationToken("duration-slow", 320, el), easing: easingToken("ease-settle", undefined, el) },
    )
  }
}
onBeforeUnmount(() => clearTimeout(outcomeTimer))

async function runAction() {
  if (!props.action || busy.value || props.disabled) return
  running.value = true
  outcome.value = null
  try {
    emit("done", await props.action())
    running.value = false
    show("done")
  } catch (error) {
    running.value = false
    fail(error)
    show("failed")
  } finally {
    running.value = false
  }
}

/*
 * The hotkey presses the real element, so whatever the app hung on the click
 * (a router link, a form submit, an `@click`) runs exactly as a click would.
 */
const root = ref<HTMLElement | ComponentPublicInstance | null>(null)
const rootEl = (): HTMLElement | null => {
  const node = root.value
  if (isHTMLElement(node)) return node
  return isHTMLElement(node?.$el) ? node.$el : null
}
let viaKey = false

// What the button says, for the key reference and the tooltip. Read from the
// DOM after render: the slot may be an icon with text beside it, or a label
// that changes ("Save" → "Saved").
const spoken = ref("")
function readSpoken() {
  const el = rootEl()
  spoken.value = String(attrs["aria-label"] ?? (el ? labelText(el).trim() : ""))
}

// The button's words without any loader in it (its own busy overlay, or one an
// app put in the slot) or anything hidden from a screen reader (the armed
// "Confirm?" that stands in for the label): a loader carries a screen-reader "Loading…" that would
// otherwise end up in the key reference as part of the button's name.
function labelText(node: Node): string {
  if (isElement(node) && (node.getAttribute("role") === "status" || node.getAttribute("aria-hidden") === "true")) return ""
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ""
  return Array.from(node.childNodes, labelText).join("")
}
onMounted(readSpoken)
onUpdated(readSpoken)

useHotkeys(() => {
  if (!props.hotkey || props.disabled) return []
  const label = spoken.value || props.hotkey
  return [
    {
      ...parseCombo(props.hotkey),
      help: { group: props.hotkeyGroup ?? labels.value.group, label, combo: props.hotkey },
      handler: () => {
        const el = rootEl()
        if (!el || busy.value) return false
        viaKey = true
        el.click()
        viaKey = false
      },
    },
  ]
})

const apple = useAppleKeyboard()
const shownCombo = computed(() =>
  props.hotkey
    ?.split("+")
    .map((key) => appleModifierLabel(key.trim(), apple.value))
    .join(apple.value ? "" : "+"),
)
// Said by the tooltip unless the app wrote its own title.
const hotkeyTitle = computed(() => {
  if (attrs.title !== undefined) return undefined
  // Inside an LpTooltip the kit's tooltip speaks for the button: a native title too drew two.
  if (attrs["data-tooltip-state"] !== undefined) return undefined
  if (!props.hotkey) return props.confirm === "hold" ? labels.value.confirmHold : undefined
  return spoken.value ? `${spoken.value} (${shownCombo.value})` : shownCombo.value
})

const sound = useSound()
const lpConfig = useLpConfig()

function onClick(event: MouseEvent) {
  // Only with `taps` on in the sound config: a click is already heard. (Checked here, not in useSound,
  // so other components' own taps are not muted by a setting about buttons.)
  if (lpConfig.value.sound?.taps) sound.play("tap")
  if (props.hotkey) {
    if (viaKey) reportHintUse(HINT_SIGNALS.hotkey)
    else if (event.detail > 0) {
      reportHintUse(HINT_SIGNALS.hotkeyTarget)
      const el = rootEl()
      if (el) noteHotkeyTarget(el, props.hotkey)
    }
  }
  void runAction()
}

const linkComponent = useLinkComponent()

const resolved = computed<{ is: string | Component; props: Record<string, unknown> }>(() => {
  if (props.as && props.as !== "a") {
    const target = props.to != null ? { to: props.to } : props.href != null ? { href: props.href } : {}
    return { is: props.as, props: props.as === "button" ? {} : target }
  }
  if (props.as === "a") return { is: "a", props: { href: props.href } }
  return resolveLink(linkComponent.value, { to: props.to, href: props.href }) ?? { is: "button", props: {} }
})

const isNativeButton = computed(() => resolved.value.is === "button")

/*
 * A disabled link has no `disabled` attribute to lean on: it must leave the tab
 * order and swallow the click. The capture phase runs before a router link's
 * own handler, which skips navigation once the event is default-prevented.
 */
function blockDisabled(event: MouseEvent): boolean {
  if (!busy.value && (!props.disabled || isNativeButton.value)) return false
  event.preventDefault()
  event.stopImmediatePropagation()
  return true
}

const confirmPress = useConfirmPress({
  mode: () => props.confirm,
  holdMs: () => props.holdMs,
  timeout: () => props.confirmTimeout,
  element: rootEl,
  blocked: () => props.disabled || busy.value,
})
const confirmState = confirmPress.state
const armed = computed(() => confirmState.value === "armed")
// A busy or disabled button drops a press it was waiting on.
watch(() => props.disabled || busy.value || !props.confirm, (off) => off && confirmPress.reset())

function guardClick(event: MouseEvent) {
  if (!blockDisabled(event)) confirmPress.guard(event, viaKey)
}

// What a screen reader is told: kept outside the button (teleported), so it
// never becomes part of the button's own name. Rendered once mounted only, so
// a server render has no teleport to place.
const mounted = ref(false)
/* Said in this button's own document (an LpFrame's, inside one), not the host page's. */
const portalTo = usePortalTarget()
onMounted(() => (mounted.value = true))
const confirmHint = ref("")
const HoldTip = defineAsyncComponent(() => import("./HoldTip.vue"))
const HOLD_TIP_MS = 2600
const tipWanted = ref(false)
const tipOpen = ref(false)
let tipTimer = 0
watch(armed, (on) => (confirmHint.value = on ? [props.confirmLabel, labels.value.confirmAgain].filter(Boolean).join(". ") : ""))
watch(confirmPress.nudged, () => {
  confirmHint.value = ""
  requestAnimationFrame(() => (confirmHint.value = labels.value.confirmHold))
  if (props.confirm !== "hold") return
  // Seen as well as heard: the title needs a hover, which a finger does not have.
  tipWanted.value = tipOpen.value = true
  window.clearTimeout(tipTimer)
  tipTimer = window.setTimeout(() => (tipOpen.value = false), HOLD_TIP_MS)
})
watch(confirmState, (state) => state !== "idle" && (tipOpen.value = false))
onBeforeUnmount(() => window.clearTimeout(tipTimer))
const holdFill = computed(() => {
  const state = confirmState.value
  const filling = state === "holding" || state === "done"
  return {
    scale: filling ? "1 1" : "0 1",
    transitionDuration: state === "holding" ? `${props.holdMs}ms` : "var(--duration-fast)",
    transitionTimingFunction: state === "holding" ? "linear" : "ease-out",
  }
})

const SPINNER_TONE: Record<string, string> = {
  solid: "text-ink-inverse",
  action: "text-ink-inverse",
  danger: "text-ink-inverse",
  light: "text-[#0b1210]",
  muted: "text-muted",
  link: "text-brand",
}
const QUIET = new Set(["ghost", "muted", "outline", "soft", "link"])
const spinnerTone = computed(() => {
  const variant = props.variant ?? "solid"
  if (QUIET.has(variant)) {
    if (props.tone === "danger") return DANGER_TEXT
    if (props.pressed) return BRAND_TEXT
  }
  return SPINNER_TONE[variant] ?? "text-ink"
})

const linkProps = computed(() => {
  if (isNativeButton.value) return {}
  if (!props.disabled) return resolved.value.props
  return resolved.value.is === "a" ? {} : resolved.value.props
})

/* `icon` alone is an icon-only square button; sized to the button. */
const ICON_SIZE = { xs: 14, sm: 15, md: 16, lg: 18 } as const
const ownSlots = useSlots()
const iconOnly = computed(() => !!props.icon && !ownSlots.default)
const squared = computed(() => props.square || iconOnly.value)

// Through useUi, so a look (or lpConfig({ ui: { button } })) can reshape every button at once.
const buttonUi = useUi<"root" | "icon">(
  "button",
  () => ({
    root: button({
      variant: props.variant,
      size: props.size,
      block: props.block,
      square: squared.value,
      glow: props.glow,
      loading: busy.value || !!outcome.value,
      confirm: !!props.confirm,
      armed: armed.value && !busy.value,
      tone: props.tone,
      pressed: props.pressed === true,
    }),
    icon: "shrink-0",
  }),
  () => props.ui,
)
const { class: classes, attrs: rest } = useMergedAttrs(() => buttonUi.value.root)

// Through paletteAction: a button registers in a palette scope without carrying the palette.
useOptionalPaletteAction({ label: () => typeof attrs["aria-label"] === "string" ? attrs["aria-label"] : undefined, element: () => rootEl(), disabled: () => props.disabled || busy.value })
// Template:
// The bindings after v-bind replace the caller's attributes of the same
// name, so where the button has nothing of its own to say they hand the
// caller's back: an `aria-disabled` given by the host (a paperclip that
// stays a focusable stop once its field is full) or its `tabindex`.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <component
    :is="resolved.is"
    ref="root"
    v-bind="mergeProps(rest, linkProps, confirm ? confirmPress.handlers : {})"
    :title="armed && squared ? (confirmLabel ?? labels.confirm) : (hotkeyTitle ?? rest.title)"
    :aria-keyshortcuts="hotkey || undefined"
    :type="isNativeButton ? type : undefined"
    :disabled="isNativeButton ? disabled : undefined"
    :aria-disabled="!isNativeButton && disabled ? 'true' : rest['aria-disabled']"
    :tabindex="!isNativeButton && disabled ? -1 : rest.tabindex"
    :aria-busy="busy ? 'true' : undefined"
    :aria-pressed="pressed === undefined ? rest['aria-pressed'] : pressed ? 'true' : 'false'"
    :data-tone="tone && tone !== 'neutral' ? tone : undefined"
    :data-variant="variant ?? 'solid'"
    :class="classes"
    @click.capture="guardClick"
    @click="onClick"
  >
    <span
      v-if="confirm === 'hold'"
      class="pointer-events-none absolute inset-0 -z-10 origin-left bg-current opacity-25 transition-[scale] rtl:origin-right"
      :style="holdFill"
      data-lp-hold-fill
      aria-hidden="true"
    />
    <LpIcon v-if="icon" :name="icon" :size="ICON_SIZE[size ?? 'md']" :class="buttonUi.icon" data-part="icon" />
    <slot />
    <LpIcon v-if="iconEnd" :name="iconEnd" :size="ICON_SIZE[size ?? 'md']" :class="buttonUi.icon" data-part="icon" />
    <template v-if="armed && !busy">
      <span
        class="pointer-events-none absolute inset-0 flex items-center justify-center px-2 animate-[rise-in_var(--duration-fast)_var(--ease-emphasized)] [--rise:3px] motion-reduce:animate-none"
        :class="spinnerTone"
        aria-hidden="true"
        data-lp-confirm-armed
      >
        <!-- A square has no room for the words: the tick asks, the hint and the live region say it. -->
        <LpIcon v-if="squared" name="lucide:check" :size="ICON_SIZE[size ?? 'md']" />
        <template v-else>{{ confirmLabel ?? labels.confirm }}</template>
      </span>
      <span
        class="lp-drain pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-current opacity-60"
        :class="spinnerTone"
        :style="{ animationDuration: `${confirmTimeout}ms` }"
        aria-hidden="true"
      />
    </template>
    <Teleport v-if="confirm && mounted" :to="portalTo">
      <LpLiveRegion :text="confirmHint" />
    </Teleport>
    <HoldTip v-if="tipWanted" :open="tipOpen" :anchor="rootEl" :text="labels.confirmHold" @close="tipOpen = false" />
    <span
      v-if="busy"
      class="pointer-events-none absolute inset-0 flex items-center justify-center animate-[fade-in_var(--duration-fast)_var(--ease-emphasized)] motion-reduce:animate-none"
      :class="spinnerTone"
      aria-hidden="true"
    >
      <!-- Shown at once: the faded label already acknowledged the click, so a
           delay would only leave the button blank. -->
      <LpLoader size="inline" tone="current" :delay="0" class="text-[1.15em]" />
    </span>
    <span
      v-else-if="outcome"
      class="pointer-events-none absolute inset-0 flex items-center justify-center animate-[rise-in_var(--duration-medium)_var(--ease-settle)] [--rise:4px] motion-reduce:animate-none"
      :class="spinnerTone"
      aria-hidden="true"
      :data-lp-outcome="outcome"
    >
      <LpIcon :name="outcome === 'done' ? 'lucide:check' : 'lucide:x'" :size="16" />
    </span>
    <Teleport v-if="action && feedback && mounted" :to="portalTo">
      <LpLiveRegion :text="outcome === 'done' ? labels.done : outcome === 'failed' ? labels.failed : ''" />
    </Teleport>
  </component>
</template>
