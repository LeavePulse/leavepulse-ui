<script lang="ts">
import type { ModalPart } from "./LpModal.vue"

/**
 * The confirm dialog's parts, for its `ui` prop, `lpConfig({ ui: { confirmDialog } })` and `[data-part]` CSS:
 * the modal's own (panel, header, title, description, body, footer...) and its own pieces.
 */
export type ConfirmDialogPart = ModalPart | "heading" | "marker" | "error" | "cancel" | "confirm" | "require" | "requireLabel" | "requireInput"
</script>

<script setup lang="ts">
// Confirmation dialog built on LpModal. Resolves an action via confirm/cancel.
import { useSound } from "../sound/useSound"
import { computed, nextTick, ref, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpModal from "./LpModal.vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import type { OverlayHistoryMode } from "../composables/useOverlayHistory"

export type ConfirmLabels = {
  confirm: string
  cancel: string
  loading: string
  failed: string
  /** Above the field `requireText` asks for; `{text}` is the text to type. */
  typeToConfirm: string
}

const props = withDefaults(
  defineProps<{
    open?: boolean
    title?: string
    description?: string
    confirmLabel?: string
    cancelLabel?: string
    /**
     * The action destroys something. Colours the confirm button, and marks the
     * title with a warning glyph — a destructive prompt should be recognisable
     * before the words are read, since it is the one dialog people dismiss on
     * reflex.
     */
    danger?: boolean
    /**
     * Override the marker: any iconify name, or `""` to leave the title plain —
     * for a `danger` action whose dialog body already carries the warning and
     * would otherwise state it twice.
     *
     * A string rather than `string | false`, deliberately: a union including
     * Boolean makes Vue boolean-cast the prop, so an absent `icon` would arrive
     * as `false` and be indistinguishable from a caller suppressing the marker.
     */
    icon?: string
    /**
     * The confirm action is in flight: the button disables and swaps to
     * `loadingLabel`, and confirming no longer closes the dialog — the owner
     * closes it once the work settles, so a failure can stay on screen.
     * Setting it from the `confirm` handler is enough; the dialog waits a tick
     * for it before deciding to close.
     */
    loading?: boolean
    loadingLabel?: string
    /**
     * The work behind the confirm button. When given, the dialog runs it,
     * shows the loading state itself, closes once it resolves and stays open
     * with the error's message when it rejects.
     */
    action?: () => unknown
    /**
     * Text the person must type, exactly, before the confirm button works:
     * the name of what is destroyed. The dialog opens on the field, and Enter
     * in it confirms once it matches. For what cannot be undone only.
     */
    requireText?: string
    /**
     * The confirm button has to be held (LpButton `confirm="hold"`): a press,
     * or Enter or Space, kept down while the fill crosses it. A plain click or
     * a short Enter only says to hold. For what cannot be undone, when typing
     * a name would be too much.
     */
    hold?: boolean
    /** Frosted glass panel, passed to LpModal. Follows `provideGlass` when unset. */
    glass?: boolean
    /** Browser history for the dialog, passed to LpModal. Follows `provideOverlayHistory` when unset. */
    history?: OverlayHistoryMode
    labels?: Partial<ConfirmLabels>
    /**
     * Classes per part: the modal's (panel, header, title, description,
     * actions, close, body, footer, aside), then heading (the title with its
     * marker), marker (the round icon), error (the failure line), cancel and
     * confirm (the buttons).
     */
    ui?: UiOverrides<ConfirmDialogPart>
  }>(),
  { glass: undefined, history: undefined },
)

const emit = defineEmits<{
  (e: "update:open", value: boolean): void
  (e: "confirm"): void
  (e: "cancel"): void
}>()

const ui = useUi<ConfirmDialogPart>(
  "confirmDialog",
  () => ({
    panel: "",
    header: "",
    title: "",
    description: "",
    actions: "",
    close: "",
    body: "",
    footer: "",
    aside: "",
    heading: "inline-flex items-center gap-2.5",
    marker: "flex size-9 shrink-0 items-center justify-center rounded-full",
    error: "mt-3 text-sm text-danger",
    require: "mt-3 flex flex-col gap-1.5",
    requireLabel: "text-sm text-muted-strong",
    requireInput: "",
    cancel: "",
    confirm: "",
  }),
  () => props.ui,
)
// The modal's own parts go on to it, where they merge over its classes.
const modalUi = computed(() => {
  const { panel, header, title, description, actions, close, body, footer, aside } = ui.value
  return { panel, header, title, description, actions, close, body, footer, aside }
})

const text = useLabels<ConfirmLabels>(
  "confirm",
  { confirm: "Confirm", cancel: "Cancel", loading: "Working…", failed: "Something went wrong.", typeToConfirm: "Type {text} to confirm" },
  () => props.labels,
)

/*
 * Only a destructive prompt is marked by default. A routine confirmation
 * ("Save these changes?") with a warning badge cries wolf, and the badge stops
 * meaning anything on the dialog where it matters.
 */
const marker = computed<string>(() => {
  if (props.icon !== undefined) return props.icon
  return props.danger ? "lucide:triangle-alert" : ""
})

const running = ref(false)
const error = ref("")
const busy = computed(() => props.loading || running.value)

// The typed text must match exactly; surrounding spaces from a paste do not count.
const typed = ref("")
const matches = computed(() => !props.requireText || typed.value.trim() === props.requireText)
// The label around the text to type, split where the translation puts it.
const labelParts = computed(() => {
  const [before = "", ...after] = text.value.typeToConfirm.split("{text}")
  return { before, after: after.join("{text}") }
})

watch(
  () => props.open,
  (open) => {
    if (open) {
      error.value = ""
      typed.value = ""
    }
  },
)

/* What a confirmed answer sounds like: a destructive one is a removal, the rest a firm confirm. */
const sound = useSound()
const confirmedSound = () => sound.play(props.danger ? "remove" : "confirm")

async function confirm() {
  if (busy.value || !matches.value) return
  error.value = ""
  emit("confirm")
  if (props.action) {
    running.value = true
    try {
      await props.action()
    } catch (e) {
      error.value = e instanceof Error && e.message ? e.message : text.value.failed
      sound.play("error")
      return
    } finally {
      running.value = false
    }
    // Heard when it is done, not when it was asked.
    confirmedSound()
    emit("update:open", false)
    return
  }
  confirmedSound()
  // A handler that sets `loading` does so through the parent, whose new props
  // reach this component only on the next render.
  await nextTick()
  if (!props.loading) emit("update:open", false)
}

// Every way out that is not the confirm button counts as a cancel: Escape, the
// scrim, the close button. None of them may close it while work is in flight.
function dismiss(open: boolean) {
  if (open) return emit("update:open", true)
  if (busy.value) return
  emit("cancel")
  emit("update:open", false)
}
</script>

<template>
  <LpModal
    :ui="modalUi"
    data-lp-confirm-dialog
    :glass="glass"
    :history="history"
    :open="open"
    :title="title"
    :description="description"
    role="alertdialog"
    @update:open="dismiss"
  >
    <template v-if="marker" #title>
      <span :class="ui.heading" data-part="heading">
        <span
          data-part="marker"
          :class="[
            ui.marker,
            danger
              ? 'border border-danger/30 bg-danger-soft text-danger'
              : 'border border-line bg-surface-soft text-muted-strong',
          ]"
        >
          <LpIcon :name="marker" :size="20" />
        </span>
        {{ title }}
      </span>
    </template>
    <slot />
    <label v-if="requireText" :class="ui.require" data-part="require">
      <span :class="ui.requireLabel" data-part="requireLabel">{{ labelParts.before }}<strong class="font-mono font-semibold text-ink select-all">{{ requireText }}</strong>{{ labelParts.after }}</span>
      <LpInput
        v-model="typed"
        :class="ui.requireInput || undefined"
        data-part="requireInput"
        autocomplete="off"
        spellcheck="false"
        :disabled="busy"
        :ui="{ input: 'font-mono' }"
      />
    </label>
    <p v-if="error" role="alert" :class="ui.error" data-part="error">{{ error }}</p>
    <template #footer>
      <LpButton variant="ghost" :disabled="busy" :class="ui.cancel || undefined" data-part="cancel" @click="dismiss(false)">
        {{ cancelLabel ?? text.cancel }}
      </LpButton>
      <LpButton
        :variant="danger ? 'danger' : 'solid'"
        :disabled="busy || !matches"
        :class="ui.confirm || undefined"
        :confirm="hold ? 'hold' : undefined"
        data-part="confirm"
        data-lp-primary
        @click="confirm"
      >
        {{ busy ? (loadingLabel ?? text.loading) : (confirmLabel ?? text.confirm) }}
      </LpButton>
    </template>
  </LpModal>
</template>
