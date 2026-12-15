<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }

export type PhoneInputLabels = {
  selectCountry: string
  placeholder: string
  search: string
  searchLabel: string
  empty: string
  tooLong: string
  tooLongFor: string
  tooShort: string
  tooShortFor: string
  invalidNumber: string
  unknownCountry: string
}

/** The phone field's parts, for its `ui` prop, `lpConfig({ ui: { phoneInput } })` and `[data-part]` CSS. */
export type PhoneInputPart = "root" | "trigger" | "flag" | "chevron" | "panel" | "searchRow" | "search" | "list" | "empty" | "option" | "name" | "dial" | "input"
</script>

<script setup lang="ts">
/*
 * Phone number field — a country picker (flag + dial code) fused with a free-text
 * number input. Picking a country sets the "+code" prefix; you can also just type
 * the whole "+…" yourself and the flag follows what you typed (longest dial-code
 * match wins). The model is the full string ("+380501234567"); a `change` event
 * also carries the parsed { country, dialCode, number } for forms that want it.
 *
 * Numbers are formatted as they are typed ("+380 50 123 4567") with
 * libphonenumber-js, loaded on first use (see phone.ts). Digits past the
 * longest number the country allows are dropped with a passing note, and a
 * number that cannot be right is marked once the field is left, with the reason
 * floating under it. v-model stays the formatted text the field shows; `change`
 * also carries `e164` ("+380501234567"), `possible` and `valid`, which
 * is what a form should store. Until the library arrives the field takes digits
 * as before, unformatted.
 */
import FieldWrapper from "./FieldWrapper.vue"
import { CONTROL_SIZE } from "./controlSize"
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport,
} from "reka-ui"
import { computed, onMounted, ref, shallowRef, useAttrs } from "vue"
import { useField, useOwnField, mergeDescribedBy } from "../composables/useField"
import { useFieldNotice, type FieldNoticeOptions } from "../composables/useFieldNotice"
import { useInputFilter } from "../composables/useInputFilter"
import { useTextHistory } from "../composables/useTextHistory"
import { FieldMenu, useFieldMenuHost } from "../composables/fieldMenuHost"
import { blurIntoMenu } from "../composables/menuRoot"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { useLabels } from "../composables/useLpConfig"
import { type Country, filterCountries, flagEmoji, loadCountries, matchCountryByValue } from "./countries"
import { OPTION_ITEM, optionStagger, COMBOBOX_FIT, COMBOBOX_PANEL, POPOVER_PANEL } from "./dropdown"
import LpFieldNotice from "./LpFieldNotice.vue"
import LpIcon from "./LpIcon.vue"
import {
  caretAfterDigits,
  digitsBefore,
  digitsOf,
  formatPhone,
  loadPhoneExamples,
  loadPhoneLib,
  type PhoneLib,
} from "./phone"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"
import PanelScrollbar from "./PanelScrollbar.vue"

export interface PhoneDetail {
  /** Matched country, or undefined when the prefix matches none. */
  country?: Country
  /** Dial code without "+", e.g. "380". Empty if unknown. */
  dialCode: string
  /** National part (digits after the dial code). */
  number: string
  /** Normalised "+380501234567"; empty when there are no digits. */
  e164: string
  /** The length fits the country. False until the formatter has loaded. */
  possible: boolean
  /** A real number for the country. False until the formatter has loaded. */
  valid: boolean
  /**
   * "MOBILE", "FIXED_LINE"… when known. The `min` metadata the field loads does
   * not carry number types, so this stays undefined unless that changes.
   */
  type?: string
}

const props = withDefaults(
  defineProps<{
    /** Full phone string, e.g. "+380501234567". Bind with v-model. */
    modelValue?: string
    /** Restrict the country list (ISO2 codes). Omit for all countries. */
    only?: string[]
    /** Default country (ISO2) used when the field is empty. */
    defaultCountry?: string
    /** Unset shows an example number for the active country. */
    placeholder?: string
    disabled?: boolean
    invalid?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    size?: "sm" | "md" | "lg"
    emptyText?: string
    searchPlaceholder?: string
    labels?: Partial<PhoneInputLabels>
    /**
     * Class overrides per part: root (the field box), trigger (the country button),
     * flag (its flag and each option's), chevron, panel (the country list's popover),
     * searchRow (the row holding the search box), search, list (the scrolling
     * options), empty (no match), option (one country), name (its name), dial (its
     * code), input (the number).
     */
    ui?: UiOverrides<PhoneInputPart>
    /**
     * The right-click menu on the number (also Shift+F10 / the menu key):
     * Copy in international format (E.164), Copy as shown, Paste, Select all,
     * Clear. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the field's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    ui: undefined,
    menu: true,
    placeholder: undefined,
    size: "md",
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  (e: "change", detail: PhoneDetail): void
}>()

// Phone keys only: digits, "+", spaces and the usual separators. Free typing of
// "+code" stays possible; letters and junk are blocked at the source.
const PHONE_CHARS = /[\d+()\-\s]/
const { onBeforeInput, onInput: filterInput, onCompositionEnd, onPaste } = useInputFilter({
  restrict: () => PHONE_CHARS,
})

// The dial-code table is code-split; it's empty until the lazy chunk resolves.
// Everything degrades gracefully meanwhile: digits still parse, the flag shows a
// neutral globe, and the list opens once data arrives.
const allCountries = ref<Country[]>([])

const countries = computed<Country[]>(() => {
  if (!props.only?.length) return allCountries.value
  const set = new Set(props.only.map((c) => c.toUpperCase()))
  return allCountries.value.filter((c) => set.has(c.iso2))
})

// Country derived from the current value (flag follows typing). Falls back to
// the default country while the field is empty.
const fallback = computed(() => {
  const iso = props.defaultCountry?.toUpperCase()
  return iso ? countries.value.find((c) => c.iso2 === iso) : undefined
})
const activeCountry = computed<Country | undefined>(
  () => matchCountryByValue(props.modelValue ?? "", countries.value) ?? fallback.value,
)

const open = ref(false)
const query = ref("")
const searchEl = ref<HTMLInputElement | null>(null)
// Ctrl+Z that always works, a cleared or reformatted value included (see useTextHistory).
useTextHistory(searchEl, { value: () => query.value })

const filtered = computed(() => filterCountries(countries.value, query.value))

const phoneLib = shallowRef<PhoneLib>()

function parse(value: string): PhoneDetail {
  const formatted = formatPhone(value, phoneLib.value)
  const country =
    (formatted.country && countries.value.find((c) => c.iso2 === formatted.country)) ??
    matchCountryByValue(value, countries.value)
  const digits = digitsOf(formatted.e164)
  const base = { e164: formatted.e164, possible: formatted.possible, valid: formatted.valid, type: formatted.type }
  if (country) return { ...base, country, dialCode: country.dial, number: digits.slice(country.dial.length) }
  return { ...base, country: undefined, dialCode: "", number: digits }
}

/*
 * The number's right-click menu. Copy comes in the two forms a number is
 * pasted elsewhere in: E.164 for a system, as shown for a person.
 */
const numberEl = ref<HTMLInputElement | null>(null)
const menuHost = useFieldMenuHost(numberEl, {
  enabled: () => props.menu,
  copyable: () => false,
  own: (menu) => {
    const value = props.modelValue ?? ""
    const e164 = value ? parse(value).e164 : ""
    return [
      menu.copyItem(e164, menu.labels.value.copyE164),
      menu.copyItem(value, menu.labels.value.copyShown),
    ]
  },
  extra: () => props.menuItems,
})

function setValue(value: string) {
  emit("update:modelValue", value)
  emit("change", parse(value))
}

/*
 * Notes float under the field: the LpFormField around it shows them when there
 * is one, otherwise the field shows its own.
 */
const notice = useFieldNotice()
const outerField = useField()
const ownNotice = computed(() => !outerField?.value.notify)
function say(message: string, options?: FieldNoticeOptions) {
  if (outerField?.value.notify) outerField.value.notify(message, options)
  else notice.show(message, options)
}
function unsay() {
  if (outerField?.value.clearNotice) outerField.value.clearNotice()
  else notice.clear()
}

/** Shown invalid after the field was left with a number that cannot be right. */
const flagged = ref(false)
const countryName = (iso?: string) =>
  (iso && countries.value.find((c) => c.iso2 === iso)?.name) || ""

/*
 * Reformat after every edit and put the caret back after the same number of
 * digits it followed, so spaces the formatter adds or moves never push it
 * around.
 */
function onInput(e: Event) {
  filterInput(e)
  const el = e.target as HTMLInputElement
  const before = digitsBefore(el.value, el.selectionStart ?? el.value.length)
  const result = formatPhone(el.value, phoneLib.value)
  if (el.value !== result.display) {
    el.value = result.display
    const caret = caretAfterDigits(result.display, Math.min(before, digitsOf(result.display).length))
    el.setSelectionRange(caret, caret)
  }
  if (flagged.value) {
    flagged.value = false
    unsay()
  }
  if (result.dropped) {
    const name = countryName(result.country)
    say(
      (name ? text.value.tooLongFor : text.value.tooLong)
        .replace("{country}", name)
        .replace("{max}", String(digitsOf(result.e164).length - (result.callingCode?.length ?? 0))),
    )
  }
  setValue(result.display)
}

/*
 * Backspace or Delete next to a space the formatter put there would only remove
 * the space, and formatting would put it straight back: the key would seem
 * dead. The digit beside it goes instead.
 */
function onKeyEdit(e: InputEvent) {
  const el = e.target as HTMLInputElement
  const start = el.selectionStart ?? 0
  const end = el.selectionEnd ?? 0
  const backward = e.inputType === "deleteContentBackward"
  const forward = e.inputType === "deleteContentForward"
  if ((!backward && !forward) || start !== end) return
  const value = el.value
  const at = backward ? start - 1 : start
  if (at < 0 || at >= value.length || /\d/.test(value[at]!)) return
  let i = at
  while (i >= 0 && i < value.length && !/\d/.test(value[i]!)) i += backward ? -1 : 1
  if (i < 0 || i >= value.length) return
  e.preventDefault()
  el.value = value.slice(0, i) + value.slice(i + 1)
  const caret = backward ? i : start
  el.setSelectionRange(caret, caret)
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

function onBeforeEdit(e: InputEvent) {
  onKeyEdit(e)
  if (!e.defaultPrevented) onBeforeInput(e)
}

/**
 * Pick a country from the list: swap the dial prefix, keep the national number.
 * If the field had a recognised country, replace just its code; otherwise prefix
 * the new code onto whatever digits are present.
 */
function chooseCountry(c: Country) {
  const detail = parse(props.modelValue ?? "")
  const national = detail.number
  setValue(`+${c.dial}${national ? " " + national : ""}`)
  open.value = false
  query.value = ""
}

onMounted(async () => {
  const [list, phone] = await Promise.all([loadCountries(), loadPhoneLib().catch(() => undefined)])
  allCountries.value = list
  phoneLib.value = phone
  // A value set before the formatter arrived is shown formatted from now on.
  if (phone && props.modelValue) {
    const display = formatPhone(props.modelValue, phone).display
    if (display !== props.modelValue) setValue(display)
  }
  if (props.placeholder === undefined) examplesFor.value = await loadPhoneExamples().catch(() => undefined)
})

/* An example number for the active country, when the consumer gave no text. */
const examplesFor = shallowRef<Awaited<ReturnType<typeof loadPhoneExamples>>>()
const shownPlaceholder = computed(() => {
  if (props.placeholder !== undefined) return props.placeholder
  const phone = phoneLib.value
  const iso = activeCountry.value?.iso2
  if (phone && examplesFor.value && iso) {
    try {
      return phone.getExampleNumber(iso as never, examplesFor.value)?.formatInternational() ?? text.value.placeholder
    } catch {
      return text.value.placeholder
    }
  }
  return text.value.placeholder
})

// The default country's "+code" is put in place when the user enters an empty
// field, and taken back out if they leave without typing a number. Seeding it
// on mount instead made every untouched optional field submit "+380 ", pass
// `required`, and read as edited.
const seeded = computed(() => (fallback.value ? `+${fallback.value.dial} ` : ""))
function onFocus() {
  if (!props.modelValue && seeded.value) setValue(seeded.value)
}
function onBlur(event: FocusEvent) {
  if (blurIntoMenu(event)) return
  if (seeded.value && props.modelValue?.trim() === seeded.value.trim()) {
    setValue("")
    return
  }
  const result = phoneLib.value && props.modelValue ? formatPhone(props.modelValue, phoneLib.value) : undefined
  if (!result || result.valid || digitsOf(result.e164).length <= (activeCountry.value?.dial.length ?? 0)) return
  flagged.value = true
  const name = countryName(result.country) || activeCountry.value?.name || ""
  const reason =
    result.problem === "too-short"
      ? (name ? text.value.tooShortFor : text.value.tooShort)
      : result.problem === "invalid-country"
        ? text.value.unknownCountry
        : text.value.invalidNumber
  say(reason.replace("{country}", name), { tone: "danger", duration: 0 })
}

const sizeClass = CONTROL_SIZE

// The control is full-width with its own frame — the two things a consumer
// placing it in a narrow column has to change, so `class="w-48"` must win.
// style lays out the frame; every other attr (name, autocomplete, @blur…)
// belongs to the number <input>.
const attrs = useAttrs()
const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid || flagged.value, disabled: props.disabled }))
const text = useLabels<PhoneInputLabels>("phoneInput", {
  selectCountry: "Select country",
  placeholder: "Phone number",
  search: "Search country…",
  searchLabel: "Search countries",
  empty: "No country",
  tooLong: "A phone number has at most {max} digits",
  tooLongFor: "Numbers in {country} have at most {max} digits after the code",
  tooShort: "This number is too short",
  tooShortFor: "Too short for {country}",
  invalidNumber: "Not a valid phone number",
  unknownCountry: "Unknown country code",
}, () => props.labels)
const noticeId = `${field.value.id ?? "lp-phone"}-notice`
const ui = useUi<PhoneInputPart>(
  "phoneInput",
  () => ({
    root: [
      "relative flex w-full items-stretch rounded-field border bg-surface-soft text-ink lp-state-size focus-within:ring-2 focus-within:ring-ring",
      sizeClass[props.size],
      field.value.invalid
        ? "border-danger focus-within:border-danger focus-within:ring-danger-soft"
        : "border-line focus-within:border-brand",
      field.value.disabled ? "cursor-not-allowed opacity-55" : "",
    ].join(" "),
    trigger: "flex shrink-0 items-center gap-1 rounded-s-field border-e border-line px-2.5 outline-none hover:bg-ink/5 data-[state=open]:bg-ink/5",
    flag: "text-base leading-none",
    chevron: "text-muted transition-transform data-[state=open]:rotate-180",
    panel: mergeClass(POPOVER_PANEL, "z-(--z-popover) w-72 max-w-[calc(100vw-1rem)] overflow-hidden", COMBOBOX_FIT),
    searchRow: "border-b border-line p-2",
    search: "lp-entry h-(--size-control-sm) w-full rounded-inner border border-line bg-surface-soft px-2.5 text-sm text-ink outline-none placeholder:text-muted focus:border-brand",
    list: "max-h-56 min-h-0 flex-1 overflow-y-auto p-1",
    empty: "px-3 py-4 text-center text-sm italic text-muted",
    option: mergeClass(OPTION_ITEM, "gap-2.5"),
    name: "min-w-0 flex-1 truncate",
    dial: "shrink-0 text-xs text-muted",
    input: "lp-autofill lp-entry min-w-0 flex-1 self-stretch bg-transparent px-3 outline-none placeholder:text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
const inputAttrs = computed(() => {
  const { style: _s, ...others } = rest.value
  return others
})

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <div
    data-lp-ring-owner
    data-lp-phone-input
    data-part="root"
    :class="rootClass"
    :style="ownAttrs() ? (attrs.style as never) : undefined"
  >
    <!-- reset-search-term-on-{select,blur}: as in LpSelect, the trigger shows
         the selection and the box only filters, so reka seeding the chosen value
         into it would pin the list to one country. Harmless today because the
         select handler clears `query` by hand, declared so it stays that way. -->
    <ComboboxRoot
      v-model:open="open"
      :ignore-filter="true"
      :reset-search-term-on-select="false"
      :reset-search-term-on-blur="false"
      :disabled="field.disabled"
      class="flex"
    >
      <ComboboxAnchor as-child>
        <ComboboxTrigger
          type="button"
          :disabled="field.disabled"
          :class="ui.trigger"
          data-part="trigger"
          :aria-label="text.selectCountry"
        >
          <span :class="ui.flag" data-part="flag">{{ activeCountry ? flagEmoji(activeCountry.iso2) : "🌐" }}</span>
          <LpIcon
            name="lucide:chevron-down"
            :size="14"
            :class="ui.chevron"
            data-part="chevron"
          />
        </ComboboxTrigger>
      </ComboboxAnchor>

      <ComboboxPortal :to="portalTo">
        <ComboboxContent
          @interact-outside="guardOutside"
          @escape-key-down="guardOutside"
          v-bind="COMBOBOX_PANEL"
          align="start"
          :class="ui.panel"
          data-part="panel"
        >
          <div :class="ui.searchRow" data-part="searchRow">
            <!--
              Update `query` from the raw DOM event, not reka's ComboboxInput
              v-model: reka defers the value to nextTick while the list is
              closed, lagging the first keystroke by one char. (See LpAutocomplete
              for the same fix.)
            -->
            <ComboboxInput
              :ref="(c) => (searchEl = (c as { $el?: HTMLInputElement } | null)?.$el ?? null)"
              :model-value="query"
              :placeholder="searchPlaceholder ?? text.search"
              :aria-label="text.searchLabel"
              auto-focus
              :class="ui.search"
              data-part="search"
              @input="query = ($event.target as HTMLInputElement).value"
            />
          </div>
          <ComboboxViewport :class="ui.list" data-part="list">
            <PanelScrollbar />
            <ComboboxEmpty :class="ui.empty" data-part="empty">
              {{ emptyText ?? text.empty }}
            </ComboboxEmpty>
            <ComboboxItem
              v-for="(c, i) in filtered"
              :key="c.iso2"
              :value="c.iso2"
              :style="optionStagger(i)"
              :class="ui.option"
              data-part="option"
              @select.prevent="chooseCountry(c)"
            >
              <span :class="ui.flag" data-part="flag">{{ flagEmoji(c.iso2) }}</span>
              <span :class="ui.name" data-part="name">{{ c.name }}</span>
              <span :class="ui.dial" data-part="dial">+{{ c.dial }}</span>
            </ComboboxItem>
          </ComboboxViewport>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>

    <input
      ref="numberEl"
      type="tel"
      inputmode="tel"
      autocomplete="tel"
      v-bind="inputAttrs"
      :id="field.id"
      :value="modelValue"
      :placeholder="shownPlaceholder"
      :disabled="field.disabled"
      :required="field.required || undefined"
      :aria-invalid="field.invalid || undefined"
      :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy, notice.message.value ? noticeId : undefined)"
      :class="ui.input"
      data-part="input"
      @beforeinput="onBeforeEdit"
      @paste="onPaste"
      @compositionend="onCompositionEnd"
      @input="onInput"
      @focus="onFocus"
      @blur="onBlur"
      @contextmenu="menuHost.onContextMenu"
    />
    <FieldMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
    <LpFieldNotice v-if="ownNotice" :notice="notice" :id="noticeId" />
  </div>
  </FieldWrapper>
</template>
