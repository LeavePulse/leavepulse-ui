<script lang="ts">
export default { inheritAttrs: false }

export interface SecretFieldLabels extends Record<string, string> {
  show: string
  hide: string
  regenerate: string
  hidden: string
  empty: string
  hidesIn: string
  loadFailed: string
}

/** The secret field's parts, for its `ui` prop, `lpConfig({ ui: { secretField } })` and `[data-part]` CSS. */
export type SecretFieldPart = "root" | "value" | "empty" | "text" | "mask" | "actions" | "reveal" | "copy" | "regenerate" | "drain"
</script>

<script setup lang="ts">
import { isElement } from "../composables/useView"
import { suppressPaletteDiscovery } from "../composables/usePaletteCommands"
/*
 * A value someone must be able to read and copy but should not have on screen
 * by default: an API key, a bot token, a webhook secret, a recovery code.
 *
 *   <LpSecretField label="Bot token" :value="token" :auto-hide="20" :regenerate="rotate" />
 *   <LpSecretField v-model="secret" input label="Webhook secret" />
 *
 * Masked by default, so a screen share or a shoulder sees dots. The mask is a
 * fixed run of dots rather than one per character: the length of a secret is
 * itself a hint about what it is. Copy works while masked — copying is the
 * common reason to open the page, and the value need not appear to do it.
 *
 * `autoHide` folds the value away again after N seconds, with a thin bar
 * running down so the person sees it is about to go; the page going to the
 * background hides it at once, since nobody is looking at a tab they left.
 *
 * Two forms. The default is a read-only display: the value may wrap, can be
 * selected, and fades between dots and text. `input` makes it an editable
 * field — that one IS LpPasswordInput (same shell, same eye button), driven
 * through its `visible` model so the timer and the copy button live here.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { useScramble } from "../composables/useScramble"
import { useLabels } from "../composables/useLpConfig"
import { useFieldControl } from "../composables/useField"
import { useGivenClass } from "../composables/classMarks"
import { mergeClass } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import FieldWrapper from "./FieldWrapper.vue"
import LpButton from "./LpButton.vue"
import LpCopyButton from "./LpCopyButton.vue"
import LpIcon from "./LpIcon.vue"
import LpPasswordInput from "./LpPasswordInput.vue"
import LpShift from "./LpShift.vue"
import LpTooltip from "./LpTooltip.vue"
import RevealToggle from "./RevealToggle.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"

const givenClass = useGivenClass()
const props = withDefaults(
  defineProps<{
    /** The secret, for the read-only display. */
    value?: string
    /**
     * Get the secret only when someone asks for it: called on reveal and on
     * copy, in place of `value`. It is forgotten once hidden, so the page never
     * holds a secret nobody is looking at, and the next reveal asks again.
     * A rejection leaves the field hidden and says so. Display form only.
     */
    load?: () => Promise<string>
    /** The secret, for the `input` form (v-model). */
    modelValue?: string
    /** Editable field instead of a display. */
    input?: boolean
    label?: string
    hint?: string
    error?: string
    placeholder?: string
    size?: "sm" | "md" | "lg"
    /** Show the copy button. On by default: copying is what a secret is shown for. */
    copyable?: boolean
    /** Offer the eye button. Off for a value that should only ever be copied, never shown. */
    revealable?: boolean
    /**
     * Seconds after which a revealed value hides itself again. Unset keeps it
     * shown until the person hides it.
     */
    autoHide?: number
    /**
     * Rotates the secret. The button spins while it runs and a failure is
     * toasted (LpButton's `action`); the new value arrives through `value`.
     * For a custom action (with a confirm, say) use the `actions` slot.
     */
    regenerate?: () => unknown
    /** Let a long value wrap onto more lines instead of staying on one. Display form only. */
    wrap?: boolean
    disabled?: boolean
    /** How many dots stand for the value while hidden. */
    maskLength?: number
    labels?: Partial<SecretFieldLabels>
    /**
     * Class overrides per part. The display form: root (the box), value (what holds
     * the text), empty (shown with no value), text (the revealed value), mask (the
     * dots), actions (the button row), reveal (show/hide), drain (the auto-hide line
     * along the bottom). Both forms: copy, regenerate (their buttons). The input
     * form's box is LpPasswordInput's, styled through `class`.
     */
    ui?: UiOverrides<SecretFieldPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Show / Hide and
     * Copy, as the buttons; in the input form, the field's editing items too.
     * False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items in the right-click menu, below the field's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { ui: undefined, size: "md", copyable: true, revealable: true, maskLength: 24, menu: true },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "copied", text: string): void
}>()

/* The secret asked for on demand, held only while it is on show. */
const lazy = computed(() => !props.input && !!props.load)
const fetched = ref<string>()
const failed = ref(false)
const asking = ref(false)
let ask = 0

/** Shown or hidden; bind it to drive the reveal from outside. */
const revealedModel = defineModel<boolean>("revealed", { default: false })
const revealed = computed({
  get: () => props.revealable && revealedModel.value && (!lazy.value || fetched.value !== undefined),
  set: (value: boolean) => { revealedModel.value = value },
})

const text = useLabels<SecretFieldLabels>(
  "secretField",
  {
    show: "Show",
    hide: "Hide",
    regenerate: "Regenerate",
    hidden: "Hidden",
    empty: "Not set",
    hidesIn: "Hides automatically",
    loadFailed: "Could not get it. Try again",
  },
  () => props.labels,
)

const secret = computed(() => (props.input ? props.modelValue : lazy.value ? fetched.value : props.value) ?? "")
/** There is something to show or copy, asked for already or not. */
const has = computed(() => !!secret.value || (lazy.value && fetched.value === undefined))
watch(
  () => lazy.value && props.revealable && revealedModel.value,
  async (on) => {
    const mine = ++ask
    asking.value = false
    if (!on) {
      fetched.value = undefined
      return
    }
    failed.value = false
    asking.value = true
    try {
      const got = await props.load!()
      if (mine === ask) fetched.value = got
    } catch {
      if (mine !== ask) return
      failed.value = true
      revealedModel.value = false
    } finally {
      if (mine === ask) asking.value = false
    }
  },
  { immediate: true },
)
const copyValue = computed(() => (lazy.value ? () => fetched.value ?? props.load!() : secret.value))
const control = useFieldControl(() => ({ wrapped: false, disabled: props.disabled }))

// Revealing decrypts the value into place, and a new value (a regenerated key)
// decrypts over the old one: the change is seen happening, not just swapped.
// Fed nothing while hidden, so every reveal plays from empty again.
const decrypt = useScramble(() => (revealed.value ? secret.value : ""), { onChange: true, duration: 650 })
const mask = computed(() => "•".repeat(props.maskLength))

// ── auto-hide ────────────────────────────────────────────────
let hideTimer: ReturnType<typeof setTimeout> | undefined
// Bumped on every reveal so the countdown bar restarts its run.
const run = ref(0)
watch(
  [revealed, () => props.autoHide],
  ([on, seconds]) => {
    clearTimeout(hideTimer)
    if (!on || !seconds) return
    run.value++
    hideTimer = setTimeout(() => (revealed.value = false), seconds * 1000)
  },
  { immediate: true },
)
// A new value (just regenerated) restarts the window rather than hiding it mid-read.
watch(secret, () => {
  if (revealed.value && props.autoHide) {
    clearTimeout(hideTimer)
    run.value++
    hideTimer = setTimeout(() => (revealed.value = false), props.autoHide * 1000)
  }
})

function onVisibility() {
  if (document.visibilityState === "hidden") revealed.value = false
}
onMounted(() => document.addEventListener("visibilitychange", onVisibility))
onBeforeUnmount(() => {
  clearTimeout(hideTimer)
  document.removeEventListener("visibilitychange", onVisibility)
})

// ── input form: the field's text is not a node we can fade, so it gets a
// short blur-in on every switch instead of snapping between dots and text.
const field = ref<{ $el?: Element } | null>(null)
watch(revealed, () => {
  if (!props.input || prefersReducedMotion()) return
  const el = field.value?.$el
  const input = isElement(el) ? el.querySelector("input") : null
  input?.animate([{ filter: "blur(4px)", opacity: 0.35 }, { filter: "blur(0)", opacity: 1 }], {
    duration: 260,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  })
})

/*
 * The menu: in the input form LpPasswordInput builds it (Show / Hide, and
 * Copy with `copyable`), so this adds nothing there but the app's items. The
 * display form has no field: Show / Hide and Copy, as its buttons.
 */
const shared = useMenuItems()
async function copySecret() {
  try {
    const value = lazy.value ? (fetched.value ?? (await props.load!())) : secret.value
    shared.copyText(value)
    emit("copied", value)
  } catch {
    failed.value = true
  }
}
const displayMenu = computed<ContextMenuItemDef[]>(() => {
  if (!props.menu) return []
  const own: ContextMenuItemDef[] = []
  if (props.revealable && has.value) {
    own.push({ label: revealed.value ? text.value.hide : text.value.show, icon: revealed.value ? "lucide:eye-off" : "lucide:eye", disabled: control.value.disabled || asking.value, onSelect: () => (revealed.value = !revealed.value) })
  }
  if (props.copyable && has.value) own.push({ ...shared.copyItem(secret.value), disabled: control.value.disabled, onSelect: copySecret })
  return joinMenus(own, props.menuItems)
})

const id = useId()
const iconSize = computed(() => (props.size === "sm" ? 14 : 16))
const copySize = computed(() => (props.size === "lg" ? "sm" : "xs"))

const ui = useUi<SecretFieldPart>(
  "secretField",
  () => ({
    root: mergeClass(
      "relative flex w-full items-center gap-1 overflow-hidden rounded-field border bg-surface-soft text-ink lp-state-size",
      props.error ? "border-danger" : "border-line",
      control.value.disabled ? "opacity-55" : "",
      props.wrap ? "py-1.5" : "",
      { sm: "min-h-(--size-control-sm) pl-2.5 pr-1 text-xs", md: "min-h-(--size-control-md) pl-3 pr-1.5 text-sm", lg: "min-h-(--size-control-lg) pl-3.5 pr-1.5 text-sm" }[props.size],
    ),
    value: "relative min-w-0 font-mono",
    empty: "block truncate font-sans text-muted",
    text: "block select-all",
    mask: "block truncate tracking-[0.12em] text-muted select-none",
    actions: "flex shrink-0 items-center gap-0.5",
    reveal: "size-7",
    copy: props.input ? "size-7" : "size-7 text-muted hover:text-ink",
    regenerate: props.input ? "size-7" : "size-7 text-muted hover:text-ink",
    drain: "lp-drain pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-brand/70",
  }),
  () => props.ui,
)

suppressPaletteDiscovery()
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// Input form: LpPasswordInput itself, with the copy button beside its eye.
//
// Display form.
</script>

<template>
  <LpPasswordInput
    v-if="input"
    ref="field"
    v-bind="$attrs"
    v-model:visible="revealed"
    class="[&_input]:font-mono"
    :model-value="modelValue"
    :placeholder="placeholder"
    :disabled="control.disabled"
    :revealable="revealable"
    :label="label"
    :hint="hint"
    :error="error"
    :size="size"
    :labels="{ show: text.show, hide: text.hide }"
    :copyable="copyable"
    :menu="menu"
    :menu-items="menuItems"
    @update:model-value="(v: string) => emit('update:modelValue', v)"
  >
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template #actions>
      <LpCopyButton
        v-if="copyable && secret"
        :value="secret"
        size="xs"
        :class="ui.copy"
        data-part="copy"
        :disabled="control.disabled"
        @copied="(t: string) => emit('copied', t)"
      />
      <slot name="actions" />
      <LpButton
        v-if="regenerate"
        variant="ghost"
        size="xs"
        square
        :class="ui.regenerate"
        data-part="regenerate"
        :aria-label="text.regenerate"
        :title="text.regenerate"
        :action="regenerate"
        :disabled="control.disabled"
      >
        <LpIcon name="lucide:refresh-cw" :size="iconSize" />
      </LpButton>
    </template>
  </LpPasswordInput>

  <FieldWrapper
    v-else
    :wrapped="!!(label || hint || error)"
    :id="id"
    :label="label"
    :hint="hint"
    :error="error"
    :class="givenClass()"
    :style="$attrs.style"
  >
    <LpContextMenu :items="displayMenu">
    <div :class="mergeClass(ui.root, label || hint || error ? '' : givenClass())" data-lp-secret data-lp-secret-field data-part="root">
      <LpShift axis="height" class="min-w-0 flex-1">
        <!-- `aria-labelledby` would need the label's id; the field context
             gives the control `id`, which LpFormField points its label at. -->
        <div :id="id" :class="ui.value" data-part="value" :aria-label="label" role="group">
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,filter] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none"
            leave-active-class="transition-[opacity,filter] duration-(--duration-fast) ease-out motion-reduce:transition-none"
            enter-from-class="opacity-0 blur-[4px]"
            leave-to-class="opacity-0 blur-[4px]"
          >
            <span v-if="failed" key="failed" :class="ui.empty" role="alert" data-part="empty">{{ text.loadFailed }}</span>
            <span
              v-else-if="!has"
              key="empty"
              :class="ui.empty"
              data-part="empty"
            >{{ placeholder ?? text.empty }}</span>
            <span v-else-if="revealed" key="shown" data-part="text" :class="[ui.text, wrap ? 'break-all whitespace-pre-wrap' : 'truncate']">
              <span aria-hidden="true">{{ decrypt.running.value ? decrypt.text.value : secret }}</span>
              <span class="sr-only">{{ secret }}</span>
            </span>
            <span v-else key="hidden" :class="ui.mask" data-part="mask" aria-hidden="true">{{ mask }}</span>
          </Transition>
          <span v-if="has && !revealed && !failed" class="sr-only">{{ text.hidden }}</span>
        </div>
      </LpShift>

      <div :class="[ui.actions, wrap ? 'self-start' : 'self-center']" data-part="actions">
        <RevealToggle
          v-if="revealable && has"
          v-model="revealed"
          :icon-size="iconSize"
          :show-label="text.show"
          :hide-label="text.hide"
          :disabled="control.disabled"
          :busy="asking"
          :controls="id"
          :class="ui.reveal"
          data-part="reveal"
        />
        <LpCopyButton
          v-if="copyable && has"
          :value="copyValue"
          :size="copySize"
          :class="ui.copy"
          data-part="copy"
          :disabled="control.disabled"
          @copied="(t: string) => emit('copied', t)"
        />
        <slot name="actions" />
        <LpTooltip v-if="regenerate" :content="text.regenerate" label>
          <LpButton
            variant="ghost"
            size="xs"
            square
            :class="ui.regenerate"
            data-part="regenerate"
            :action="regenerate"
            :disabled="control.disabled"
          >
            <LpIcon name="lucide:refresh-cw" :size="iconSize" />
          </LpButton>
        </LpTooltip>
      </div>

      <!-- The auto-hide window running out, as a hairline along the bottom. -->
      <Transition
        enter-active-class="transition-opacity duration-(--duration-fast)"
        leave-active-class="transition-opacity duration-(--duration-fast)"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
      >
        <span
          v-if="revealed && autoHide"
          :key="run"
          :class="ui.drain"
          data-part="drain"
          :style="{ animationDuration: `${autoHide}s` }"
          :title="text.hidesIn"
          aria-hidden="true"
        />
      </Transition>
    </div>
    </LpContextMenu>
  </FieldWrapper>
</template>

