<script lang="ts">
// Attributes (class, aria-*, data-*) reach the button itself, merged by LpButton.
export default { inheritAttrs: false }

/** The copy button's parts, for its `ui` prop, `lpConfig({ ui: { copyButton } })` and `[data-part]` CSS. */
export type CopyButtonPart = "root" | "glyph" | "pages" | "check" | "failed" | "label"

export interface CopyButtonLabels extends Record<string, string> {
  copy: string
  copied: string
  failed: string
}

/**
 * What to copy: the text, or a function that produces it when clicked. A
 * `Blob` is copied as itself (an image as PNG, see useClipboard).
 */
export type CopyValue =
  | string
  | number
  | Blob
  | (() => string | number | Blob | Promise<string | number | Blob>)
</script>

<script setup lang="ts">
/*
 * The one copy button: an icon that turns into a tick for a moment, a tip
 * that says "Copy" and then "Copied", and nothing thrown when the clipboard
 * refuses.
 *
 * Several kit components drew their own (the code block's header, the
 * toaster's message copy, the lightbox's image copy), each with its own icon
 * swap that snapped from one glyph to the other. This one cross-fades the two
 * glyphs in place — the copy icon shrinks and turns away as the tick grows in
 * — so the confirmation reads as the button answering, not as a redraw.
 *
 * `value` may be a function, sync or async, for text that is expensive or
 * secret enough to fetch only when someone actually asks for it (a token
 * revealed by the server on demand). While it resolves the button shows its
 * spinner. Note the browser's clipboard wants the write to stay close to the
 * click; a getter that takes seconds may be refused, which surfaces as the
 * `failed` state and the `error` event rather than as an exception.
 *
 * The confirmation is one drawing, not two glyphs: the two pages of the copy
 * icon slide onto each other and fold away, and the tick then draws itself in
 * with its pen (DrawnMark, shared with LpCheckbox). Going back, the tick is
 * rubbed out and the pages come apart again. With `sheen`, a soft band of
 * light crosses the text that was copied at the same moment (sheenOnce, which
 * a host copying by another route calls itself).
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { computed, ref, useAttrs } from "vue"
import { COPY_LABELS, useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import type { Unchecked } from "./unchecked"
import { sheenOnce } from "../composables/sheen"
import { isHTMLElement } from "../composables/realm"
import DrawnMark from "./DrawnMark.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpTooltip from "./LpTooltip.vue"

const props = withDefaults(
  defineProps<{
    /** The text to copy, or a (possibly async) function that returns it on click. */
    value: CopyValue
    /** LpButton's sizes, so it sits in a toolbar of buttons at the same height. */
    size?: "xs" | "sm" | "md" | "lg"
    /**
     * Glyph size in px, for a toolbar whose other icons are drawn at their
     * own size (the lightbox's 18px row). Defaults to what suits `size`.
     */
    iconSize?: number
    /** LpButton's look. `ghost` by default: a copy button is a helper beside something, not a call to action. */
    variant?: "solid" | "action" | "outline" | "soft" | "ghost" | "muted"
    /**
     * Visible text beside the icon. Without it the button is a square icon
     * button and the tip names it; with it the tip only says how the copy went.
     */
    label?: string
    /** A toast on success too, for a copy whose button is about to leave the screen (a menu, a closing dialog). */
    toast?: string | false
    /**
     * Show the tick now, for a copy made some other way: a Ctrl+C shortcut on
     * the row, a "Copy" item in its menu. The button then confirms it too, so
     * there is one place that says the clipboard holds this value.
     */
    copied?: boolean
    disabled?: boolean
    /** Where the tip opens. */
    side?: "top" | "right" | "bottom" | "left"
    /**
     * A soft band of light crosses the copied text when the copy lands.
     * `true` runs it over the element holding the button (the field it sits
     * in, beside its text); an element runs it over that one. Off by default.
     */
    sheen?: Unchecked<boolean | HTMLElement | null>
    labels?: Partial<CopyButtonLabels>
    /**
     * Classes for the parts: root (the button), glyph (the icon's box), pages
     * (the copy icon), check (the tick), failed (the cross), label (the
     * visible text).
     */
    ui?: UiOverrides<CopyButtonPart>
  }>(),
  { size: "sm", variant: "ghost", toast: false, side: "top", sheen: false },
)

const emit = defineEmits<{
  /**
   * The value reached the clipboard: its text, or for a `Blob` an empty
   * string and the blob itself second, so handlers written for text keep
   * their `(text: string)` shape.
   */
  (e: "copied", text: string, blob?: Blob): void
  /** The getter threw or the clipboard refused. */
  (e: "error", error: unknown): void
}>()

const text = useLabels<CopyButtonLabels>(
  "copyButton",
  COPY_LABELS,
  () => props.labels,
)

const { copy, copied: justCopied } = useClipboard()
const busy = ref(false)
const failed = ref(false)
let failTimer: ReturnType<typeof setTimeout> | undefined

const state = computed<"idle" | "copied" | "failed">(() =>
  failed.value ? "failed" : justCopied.value || props.copied ? "copied" : "idle",
)

async function run() {
  if (busy.value || props.disabled) return
  let value: string | Blob
  try {
    let raw = props.value
    if (typeof raw === "function") {
      busy.value = true
      raw = await raw()
    }
    value = raw instanceof Blob ? raw : String(raw)
  } catch (error) {
    busy.value = false
    fail(error)
    return
  }
  busy.value = false
  if (await copy(value, { toast: props.toast })) {
    failed.value = false
    shine()
    if (value instanceof Blob) emit("copied", "", value)
    else emit("copied", value)
  } else fail(new Error("Clipboard unavailable"))
}

const button = ref<{ $el?: unknown } | null>(null)
function shine() {
  // Written bare (`<LpCopyButton sheen>`) it arrives as "": Unchecked props are not cast.
  const sheen = (props.sheen as unknown) === "" || props.sheen
  if (!sheen) return
  const el = button.value?.$el
  sheenOnce(sheen === true ? (isHTMLElement(el) ? el.parentElement : null) : sheen)
}

function fail(error: unknown) {
  failed.value = true
  clearTimeout(failTimer)
  failTimer = setTimeout(() => (failed.value = false), 1800)
  emit("error", error)
}

const tip = computed(() =>
  state.value === "copied" ? text.value.copied : state.value === "failed" ? text.value.failed : text.value.copy,
)
const iconSize = computed(() => props.iconSize ?? { xs: 13, sm: 14, md: 16, lg: 16 }[props.size])
const attrs = useAttrs()

// The root goes to LpButton as its own `ui.root`, so the consumer's class,
// merged there over it, still wins.
const ui = useUi<CopyButtonPart>(
  "copyButton",
  () => ({
    root: "",
    glyph: "relative inline-grid shrink-0 place-items-center",
    pages: "col-start-1 row-start-1 size-full",
    check: "col-start-1 row-start-1 size-full text-action",
    failed: "col-start-1 row-start-1 text-danger",
    label: "",
  }),
  () => props.ui,
)
</script>

<template>
  <LpTooltip :content="tip" :label="!label" :side="side" :disabled="!!label && state === 'idle'">
    <LpButton
      ref="button"
      data-lp-copy-button
      data-part="root"
      v-bind="attrs"
      :ui="{ root: ui.root }"
      :variant="variant"
      :size="size"
      :square="!label"
      :disabled="disabled"
      :loading="busy"
      :data-state="state"
      @click="run"
    >
      <span class="lp-copy-glyph" :class="ui.glyph" data-part="glyph" :data-state="state" :style="{ width: `${iconSize}px`, height: `${iconSize}px` }">
        <!-- One drawing in one spot: the copy icon's two pages merge and fold
             away as the tick draws in over them. -->
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          class="lp-copy-glyph__pages"
          :class="ui.pages"
          data-part="pages"
        >
          <rect data-page="front" x="8" y="8" width="14" height="14" rx="2" />
          <path data-page="back" d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
        </svg>
        <DrawnMark :mark="state === 'copied' ? 'check' : null" :class="ui.check" data-part="check" />
        <LpIcon
          name="lucide:x"
          :size="iconSize"
          class="lp-glyph-swap"
          :class="ui.failed"
          data-part="failed"
          :data-on="state === 'failed' || undefined"
        />
      </span>
      <span v-if="label" :class="ui.label" data-part="label">{{ label }}</span>
    </LpButton>
  </LpTooltip>
  <!-- The tip only speaks on hover/focus; the result is announced either way. -->
  <LpLiveRegion :text="state === 'idle' ? '' : tip" />
</template>


<style scoped>
/*
 * Idle → copied: the pages slide 3 units each onto the middle (fast), then
 * the merged page shrinks and fades while the tick draws in over it. Coming
 * back the tick goes first and the pages return a beat later.
 */
.lp-copy-glyph {
  --draw-delay: calc(var(--duration-fast) * 0.7);
}
.lp-copy-glyph__pages > * {
  transform-origin: 12px 12px;
  transition:
    translate var(--duration-fast) var(--ease-emphasized) calc(var(--duration-fast) * 0.4),
    scale var(--duration-fast) var(--ease-spring) calc(var(--duration-fast) * 0.4),
    opacity var(--duration-fast) ease calc(var(--duration-fast) * 0.4);
}
.lp-copy-glyph:not([data-state="idle"]) .lp-copy-glyph__pages > * {
  scale: 0.5;
  opacity: 0;
  transition:
    translate var(--duration-fast) var(--ease-emphasized),
    scale var(--duration-fast) var(--ease-emphasized) calc(var(--duration-fast) * 0.6),
    opacity var(--duration-fast) ease calc(var(--duration-fast) * 0.6);
}
.lp-copy-glyph[data-state="copied"] [data-page="front"] {
  translate: -3px -3px;
}
.lp-copy-glyph[data-state="copied"] [data-page="back"] {
  translate: 3px 3px;
}
@media (prefers-reduced-motion: reduce) {
  .lp-copy-glyph__pages > *,
  .lp-copy-glyph:not([data-state="idle"]) .lp-copy-glyph__pages > * {
    transition: none;
  }
}
</style>
