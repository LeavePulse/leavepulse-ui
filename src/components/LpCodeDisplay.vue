<script lang="ts">
export default { inheritAttrs: false }

export interface CodeDisplayLabels extends Record<string, string> {
  show: string
  hide: string
  hidden: string
  expiresIn: string
  expired: string
  saved: string
}

/** The code display's parts, for its `ui` prop, `lpConfig({ ui: { codeDisplay } })` and `[data-part]` CSS. */
export type CodeDisplayPart = "root" | "row" | "code" | "group" | "char" | "separator" | "actions" | "reveal" | "copy" | "expiry" | "ack"
</script>

<script setup lang="ts">
/*
 * A short code a person reads off the screen, types somewhere else or writes
 * down: a one-time sign-in code, a pairing code for a device, a recovery key,
 * a licence key. Not a field (that is LpOtpInput) and not source code (that is
 * LpCodeBlock): it is shown to be transcribed.
 *
 *   <LpCodeDisplay code="482913" :expires-at="expires" />
 *   <LpCodeDisplay code="K7QF-29XM-PL4D-8WNA" masked ack v-model:saved="saved" />
 *
 * What makes a code easy to transcribe: big monospace characters, every one
 * the same width, broken into groups of 3–4 the eye can hold (`groupCode`).
 * The separators are drawn, not text — selecting or copying the code gives
 * the characters alone, which is what the place it is pasted into expects.
 *
 * A new code (regenerated, refreshed) turns over character by character
 * rather than being swapped, so it is plain that it changed; revealing a
 * masked code turns the dots over the same way.
 *
 * `expiresAt` adds a countdown with a draining bar (LpCountdown); at zero the code dims and
 * can no longer be copied, and `expired` fires so the app can fetch a new one.
 * `ack` adds "I've saved this", for codes shown once (recovery keys) where the
 * app should not let the person continue before they have kept it.
 */
import { useOwnField } from "../composables/useField"
import FieldWrapper from "./FieldWrapper.vue"
import { computed, ref, watch } from "vue"
import { LazyMenu, useReadingMenu } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useNow } from "../composables/useNow"
import LpCheckbox from "./LpCheckbox.vue"
import LpCopyButton from "./LpCopyButton.vue"
import LpCountdown from "./LpCountdown.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import RevealToggle from "./RevealToggle.vue"
import { groupCode } from "./fieldText"
import { ceilToSecond, formatTime, msToNextSecond, toEpoch } from "./timeSpan"

const props = withDefaults(
  defineProps<{
    code: string
    /** A name above it, as on LpInput (it wraps itself in LpFormField). */
    label?: string
    hint?: string
    error?: string
    /** Marks it invalid without a message of its own (what `form.field()` hands it beside `error`). */
    invalid?: boolean
    /** One size for every group, or exact sizes in order. Unset picks 3s or 4s by length. */
    groups?: number | number[]
    /** Drawn between groups: `""` (a gap, the default), `"-"`, `"·"`, `" "`. */
    separator?: string
    /** Copy with separators (`grouped`) or the characters alone (`raw`, default). */
    copyAs?: "raw" | "grouped"
    /** Hidden until revealed (v-model:revealed). Copy still works while hidden. */
    masked?: boolean
    copyable?: boolean
    /** When the code stops working; shows a countdown. */
    expiresAt?: Date | number | string
    /**
     * When it was issued, for the countdown bar's full length. Unset, the bar
     * starts full at the moment it first appears.
     */
    issuedAt?: Date | number | string
    /** Add the "I've saved this" confirmation (v-model:saved). */
    ack?: boolean
    size?: "sm" | "md" | "lg"
    labels?: Partial<CodeDisplayLabels>
    /**
     * Class overrides per part: root, row (the code and its buttons), code (the
     * characters), group (one run between separators), char (one character cell),
     * separator, actions (the button pair), reveal (the show/hide button), copy (the
     * copy button), expiry (the countdown line), ack (the "I've saved this" box).
     */
    ui?: UiOverrides<CodeDisplayPart>
    /**
     * Right-click menu: Copy (grouped, as drawn), Copy without separators,
     * Show / Hide when masked, then `menuItems`. Default on; false leaves the
     * browser's own. Shift+F10 on its copy or show button opens it too.
     */
    menu?: boolean
    /** The app's actions, below the built-ins. Given, the code is also a Tab stop. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { ui: undefined, separator: "", copyAs: "raw", copyable: true, size: "md", menu: true },
)

const emit = defineEmits<{
  (e: "expired"): void
  (e: "copied", text: string): void
}>()

const revealed = defineModel<boolean>("revealed", { default: false })
const saved = defineModel<boolean>("saved", { default: false })

const text = useLabels<CodeDisplayLabels>(
  "codeDisplay",
  {
    show: "Show code",
    hide: "Hide code",
    hidden: "Code hidden",
    expiresIn: "Expires in",
    expired: "Expired",
    saved: "I've saved this code",
  },
  () => props.labels,
)

const parts = computed(() => groupCode(props.code, props.groups))
const hidden = computed(() => props.masked && !revealed.value)
const copyText = computed(() =>
  props.copyAs === "grouped" ? parts.value.join(props.separator || " ") : parts.value.join(""),
)
// Spelled out with spaces so a screen reader reads characters, not a "word".
const spoken = computed(() => parts.value.map((g) => Array.from(g).join(" ")).join(", "))

// ── countdown ────────────────────────────────────────────────
// The default expiry row IS LpCountdown. The clock here only feeds the slot's
// props and the `expired` event, which must work when the slot is replaced
// too; useNow wakes on the second boundary and sleeps in a hidden tab.
const end = computed(() => {
  const at = toEpoch(props.expiresAt)
  return Number.isNaN(at) ? undefined : at
})
// Without `issuedAt` the bar starts full the moment the code first appears.
const start = ref(Date.now())
watch(
  [end, () => props.issuedAt],
  () => {
    const issued = toEpoch(props.issuedAt)
    start.value = Number.isNaN(issued) ? Date.now() : issued
  },
  { immediate: true },
)
const now = useNow(() => end.value !== undefined && end.value > Date.now(), {
  nextIn: (at) => msToNextSecond((end.value ?? at) - at),
  restartOn: end,
})

const remaining = computed(() => (end.value === undefined ? undefined : Math.max(0, end.value - now.value)))
const expired = computed(() => remaining.value === 0)
const fraction = computed(() => {
  if (end.value === undefined) return 1
  const total = end.value - start.value
  return total > 0 ? Math.min(1, (remaining.value ?? 0) / total) : 0
})
// The last fifth of the wait is urgent, as the bar has always turned there.
const urgentAt = computed(() => (end.value === undefined ? undefined : Math.max(0, end.value - start.value) * 0.2 / 1000))
watch(expired, (out) => out && emit("expired"))

const SIZE = {
  sm: { text: "text-lg", gap: "gap-2", icon: 14 },
  md: { text: "text-2xl", gap: "gap-3", icon: 16 },
  lg: { text: "text-4xl", gap: "gap-4", icon: 18 },
} as const

/* `label`, `hint`, `error` as on LpInput: the display wraps itself in LpFormField and is named by its label. */
const { field, wrapper, ownAttrs } = useOwnField(() => ({ invalid: props.invalid, label: props.label, hint: props.hint, error: props.error }))
const ui = useUi<CodeDisplayPart>(
  "codeDisplay",
  () => ({
    root: "inline-flex max-w-full flex-col gap-3",
    row: "flex flex-wrap items-center gap-x-2 gap-y-1",
    code: "flex flex-wrap items-center font-mono font-semibold tracking-normal text-ink tabular-nums transition-opacity duration-(--duration-medium)",
    group: "inline-flex",
    char: "w-[1ch]",
    separator: "-mx-1 select-none text-muted/70",
    actions: "flex items-center gap-0.5",
    reveal: "",
    copy: "text-muted hover:text-ink",
    expiry: "flex max-w-64 flex-wrap items-center gap-1.5 text-xs",
    ack: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())

/*
 * Copy (as drawn, its groups apart) and Copy without separators (the
 * characters alone, what a form wants pasted); Show or Hide when masked.
 * An expired code offers nothing to copy.
 */
const { host, tabindex, mark, ring } = useReadingMenu({
  yields: false,
  menu: () => props.menu,
  menuItems: () => props.menuItems,
  title: () => props.label,
  items: (b) => {
    const t = b.labels.value
    const shown = parts.value.join(props.separator || " ")
    return [
      { ...b.copyItem(shown), disabled: expired.value || !shown },
      { ...b.copyItem(props.code, t.copyPlain), disabled: expired.value || !props.code },
      ...(props.masked
        ? [{ label: revealed.value ? t.hide : t.show, icon: revealed.value ? "lucide:eye-off" : "lucide:eye", onSelect: () => (revealed.value = !revealed.value) }]
        : []),
    ]
  },
})
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <div
    :class="[rootClass, ring]"
    :tabindex="tabindex"
    :data-lp-menu-host="mark"
    data-lp-code-display
    data-part="root"
    v-bind="rest"
    :role="field.labelId ? 'group' : undefined"
    :aria-labelledby="field.labelId"
    @contextmenu="host.onContextMenu"
  >
    <div :class="ui.row" data-part="row">
      <div
        data-part="code"
        :class="[ui.code, SIZE[size].text, SIZE[size].gap, expired ? 'opacity-35' : '']"
      >
        <span class="sr-only">{{ hidden ? text.hidden : spoken }}</span>
        <template v-for="(group, g) in parts" :key="g">
          <span
            v-if="g > 0 && separator"
            aria-hidden="true"
            :class="ui.separator"
            data-part="separator"
          >{{ separator }}</span>
          <span aria-hidden="true" :class="ui.group" data-part="group">
            <!-- One cell per character, each exactly 1ch, so dots and
                 characters take the same room and nothing shifts on reveal. -->
            <LpRollingText
              v-for="(char, c) in Array.from(group)"
              :key="c"
              :value="hidden ? '•' : char"
              mode="flip"
              :duration="260 + (g * 4 + c) * 28"
              :class="ui.char"
              data-part="char"
            />
          </span>
        </template>
      </div>

      <div :class="ui.actions" data-part="actions">
        <RevealToggle
          v-if="masked"
          v-model="revealed"
          :class="ui.reveal"
          data-part="reveal"
          :icon-size="SIZE[size].icon"
          :show-label="text.show"
          :hide-label="text.hide"
        />
        <LpCopyButton
          v-if="copyable"
          :value="copyText"
          size="sm"
          :class="ui.copy"
          data-part="copy"
          :disabled="expired"
          @copied="(t: string) => emit('copied', t)"
        />
      </div>
    </div>

    <slot
      v-if="remaining !== undefined"
      name="expiry"
      :remaining="remaining"
      :formatted="formatTime(ceilToSecond(remaining), 'clock')"
      :expired="expired"
      :fraction="fraction"
    >
      <!-- LpCountdown lays its digits and its bar out itself; `contents` lets
           them join this row instead, so the label sits beside the digits and
           the bar wraps onto a line of its own under all three. -->
      <div :class="[ui.expiry, expired ? 'text-danger' : 'text-muted']" data-part="expiry">
        <LpIcon :name="expired ? 'lucide:timer-off' : 'lucide:timer'" :size="12" />
        <LpRollingText :value="expired ? text.expired : text.expiresIn" align="start" />
        <LpCountdown
          :to="end"
          :from="start"
          progress="bar"
          :urgent-at="urgentAt"
          :labels="{ done: text.expired }"
          class="contents text-ink"
        >
          <!-- Nothing in place of 0:00: the label already says it is over. -->
          <template #done />
        </LpCountdown>
      </div>
    </slot>

    <LpCheckbox v-if="ack" v-model="saved" :label="text.saved" :class="ui.ack" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
  </FieldWrapper>
</template>
