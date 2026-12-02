<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The address field's parts, for its `ui` prop, `lpConfig({ ui: { addressInput } })` and `[data-part]` CSS. */
export type AddressInputPart = "root" | "line" | "search" | "mapButton" | "cityRow" | "mapRow" | "coords" | "preview"
</script>

<script setup lang="ts">
/*
 * Postal address form — street, optional second line, city, postcode and
 * country — with live suggestions on the text fields and a button that opens a
 * map to drop a pin instead of typing.
 *
 * Everything external is swappable. `provider` is any GeocodeProvider (default:
 * public Nominatim), `tiles` any {z}/{x}/{y} server (default: OSM), and the
 * `map` slot replaces the built-in picker outright for apps that already ship
 * Leaflet or MapLibre. Nothing map-related is imported until the dialog opens:
 * the picker is an async component, so the tile maths stays out of the bundle
 * of every form that never shows a map.
 */
import FieldWrapper from "./FieldWrapper.vue"
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue"
import { useAsyncTask } from "../composables/useAsyncTask"
import {
  type AddressField,
  type AddressLabels,
  type AddressSuggestion,
  type AddressValue,
  type GeocodeProvider,
  type LatLon,
  OSM_TILES,
  type TileSource,
  createNominatimProvider,
  emptyAddress,
  formatAddress,
} from "./address"
import { type Country, flagEmoji, loadCountries } from "./countries"
import LpAutocomplete from "./LpAutocomplete.vue"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpFormField from "./LpFormField.vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpModal from "./LpModal.vue"
import LpSelect from "./LpSelect.vue"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus, useMenuItems } from "./menuItems"

const LpMapPicker = defineAsyncComponent(() => import("./LpMapPicker.vue"))

const props = withDefaults(
  defineProps<{
    /** The address. Bind with v-model. */
    modelValue?: AddressValue
    /** Geocoder for suggestions and for the map's reverse lookup. */
    provider?: GeocodeProvider
    /** Tile server handed to the built-in picker. */
    tiles?: TileSource
    /** Restrict the country list (ISO2). Omit for every country. */
    only?: string[]
    /** Show the "apartment, suite" line. */
    secondLine?: boolean
    /** Suggestions start after this many characters. */
    minChars?: number
    /** Debounce before a suggestion request goes out. */
    debounce?: number
    /** Accept-Language for the geocoder. */
    language?: string
    disabled?: boolean
    /** Mark every part of the address invalid (also set by a surrounding LpFormField's error). */
    invalid?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    size?: "sm" | "md" | "lg"
    /** Hide the map button when picking a point makes no sense. */
    hideMap?: boolean
    labels?: Partial<AddressLabels>
    /**
     * Class overrides per part: root (the group), line (the street row), search (the
     * street autocomplete), mapButton (the square map button beside it), cityRow (the
     * city and postal code row), mapRow (the row under the country), coords (the
     * picked point), preview (the address read back in the map dialog).
     */
    ui?: UiOverrides<AddressInputPart>
    /**
     * The right-click menus: each part's own field menu, and on all of them
     * (and on the group) Copy as one line and Pick on map. False leaves the
     * browser's own menus.
     */
    menu?: boolean
    /** The app's own items, below the address's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    menu: true,
    tiles: () => OSM_TILES,
    minChars: 3,
    debounce: 350,
    size: "md",
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: AddressValue): void
  /** A point was confirmed on the map, after the address was filled in. */
  (e: "pick", value: LatLon): void
}>()

const DEFAULT_LABELS: AddressLabels = {
  line: "Street and number",
  linePlaceholder: "Baker Street 221B",
  secondLine: "Apartment, suite (optional)",
  secondLinePlaceholder: "Flat 4",
  city: "City",
  cityPlaceholder: "London",
  postalCode: "Postcode",
  postalCodePlaceholder: "NW1 6XE",
  country: "Country",
  countryPlaceholder: "Select country…",
  countrySearch: "Search country…",
  pickOnMap: "Pick on map",
  mapTitle: "Pick a location",
  mapHint: "Click the map to drop a pin, drag to move around.",
  use: "Use this address",
  cancel: "Cancel",
  searching: "Searching…",
  noSuggestions: "No suggestions",
  nothingHere: "No address found here",
}

// The app-wide config reaches the form too, not only the `labels` prop.
const text = useLabels<AddressLabels>("addressInput", DEFAULT_LABELS, () => props.labels)

// One provider instance for the component's lifetime, so a parent that passes
// none doesn't get a new Nominatim client on every render.
const fallbackProvider = createNominatimProvider()
const geocoder = computed(() => props.provider ?? fallbackProvider)

const value = computed<AddressValue>(() => props.modelValue ?? emptyAddress())

// Patches build on the last value emitted, not on the prop: the prop only
// catches up on the parent's next render, and two patches in one tick (the
// text a suggestion fills in, then the parts it resolved) would otherwise each
// start from the stale value and the second would undo the first.
let latest: AddressValue | undefined
watch(
  () => props.modelValue,
  () => (latest = undefined),
)
function patch(changes: Partial<AddressValue>) {
  latest = { ...(latest ?? value.value), ...changes }
  emit("update:modelValue", latest)
}

// A part typed by hand describes a different place than the point a suggestion
// or the map resolved, so the coordinates go with it: kept, they would pin the
// stored address to somewhere else.
function edit(changes: Partial<AddressValue>) {
  patch({ ...changes, lat: undefined, lon: undefined })
}

const allCountries = ref<Country[]>([])
const countries = computed(() => {
  const only = props.only?.map((code) => code.toUpperCase())
  return only?.length ? allCountries.value.filter((c) => only.includes(c.iso2)) : allCountries.value
})
const countryOptions = computed(() =>
  countries.value.map((country) => ({
    value: country.iso2,
    label: `${flagEmoji(country.iso2)} ${country.name}`,
  })),
)

onMounted(async () => {
  allCountries.value = await loadCountries()
})

/*
 * Suggestions for one text field. Each field keeps its own list and in-flight
 * request; a newer keystroke aborts the previous fetch so a slow response can
 * never overwrite a fresher one.
 */
function useSuggestions(field: AddressField) {
  const options = ref<AddressSuggestion[]>([])
  const task = useAsyncTask<AddressSuggestion[]>()

  function query(term: string) {
    if (term.trim().length < props.minChars) {
      task.cancel()
      options.value = []
      return
    }
    task.run(
      (signal) =>
        geocoder.value.search(term.trim(), field, {
          country: value.value.country || undefined,
          language: props.language,
          signal,
        }),
      {
        delay: props.debounce,
        apply: (found) => (options.value = found),
        // Network failure: leave the field usable as free text.
        fail: () => (options.value = []),
      },
    )
  }

  return { options, loading: task.pending, query }
}

const lineSuggestions = useSuggestions("line")
const citySuggestions = useSuggestions("city")

/** Take whatever parts a chosen suggestion resolved, keeping typed-in values. */
function applySuggestion(suggestion: AddressSuggestion, keep: keyof AddressValue) {
  const parsed = suggestion.address
  const changes: Partial<AddressValue> = { lat: suggestion.lat, lon: suggestion.lon }
  if (parsed.line && keep !== "line") changes.line = parsed.line
  if (parsed.city) changes.city = parsed.city
  if (parsed.postalCode) changes.postalCode = parsed.postalCode
  if (parsed.country) changes.country = parsed.country
  patch(changes)
}

function onLineSelect(chosen: string) {
  const suggestion = lineSuggestions.options.value.find((option) => option.value === chosen)
  if (suggestion) applySuggestion(suggestion, "line")
}

function onCitySelect(chosen: string) {
  const suggestion = citySuggestions.options.value.find((option) => option.value === chosen)
  if (suggestion) applySuggestion(suggestion, "city")
}

const mapOpen = ref(false)
const point = ref<LatLon | undefined>()
const resolved = ref<AddressSuggestion | undefined>()
const resolving = ref(false)

const countryName = computed(
  () => countries.value.find((c) => c.iso2 === value.value.country)?.name,
)

/*
 * The address's own items, in every part's right-click menu and the group's:
 * the whole address as one line (the second line in it too), and the map.
 */
const shared = useMenuItems()
const oneLine = computed(() =>
  formatAddress({ ...value.value, line: [value.value.line, value.value.line2].filter(Boolean).join(", ") }, countryName.value),
)
const groupMenu = computed<ContextMenuItemDef[]>(() =>
  props.menu
    ? joinMenus(
        [
          shared.copyItem(oneLine.value, shared.labels.value.copyOneLine),
          ...(props.hideMap ? [] : [{ label: text.value.pickOnMap, icon: "lucide:map", disabled: field.value.disabled, onSelect: () => (mapOpen.value = true) }]),
        ],
        props.menuItems,
      )
    : [],
)

const preview = computed(() => {
  if (resolving.value) return text.value.searching
  if (!point.value) return text.value.mapHint
  if (!resolved.value) return text.value.nothingHere
  const parsed = resolved.value.address
  return formatAddress(
    {
      line: parsed.line ?? "",
      city: parsed.city ?? "",
      postalCode: parsed.postalCode ?? "",
      country: parsed.country ?? "",
    },
    countries.value.find((c) => c.iso2 === parsed.country)?.name,
  )
})

watch(mapOpen, (open) => {
  if (!open) return
  // Reopening starts from the address already on the form, so the map lands
  // where the user left off rather than in the middle of Europe.
  point.value = value.value.lat != null && value.value.lon != null
    ? { lat: value.value.lat, lon: value.value.lon }
    : undefined
  resolved.value = undefined
})

// Pins dropped in quick succession each start a lookup; only the latest one's
// answer may describe the pin on screen.
const reverse = useAsyncTask<AddressSuggestion | undefined>()
watch(reverse.pending, (busy) => (resolving.value = busy))

function onPick(next: LatLon) {
  point.value = next
  resolved.value = undefined
  reverse.run(
    () => geocoder.value.reverse(next.lat, next.lon, { language: props.language }),
    {
      apply: (found) => (resolved.value = found),
      fail: () => (resolved.value = undefined),
    },
  )
}

/** Confirm the pin: fill in whatever came back and always keep the point. */
function confirmPoint() {
  if (!point.value) return
  const parsed = resolved.value?.address ?? {}
  patch({
    line: parsed.line ?? value.value.line,
    city: parsed.city ?? value.value.city,
    postalCode: parsed.postalCode ?? value.value.postalCode,
    country: parsed.country ?? value.value.country,
    lat: point.value.lat,
    lon: point.value.lon,
  })
  emit("pick", point.value)
  mapOpen.value = false
}

/*
 * The address is a group of fields, each with its own label, so a surrounding
 * LpFormField cannot point its label at one input. Its label names the group
 * instead, its message describes it, and its invalid and disabled states reach
 * every part: each inner field provides its own context, which would otherwise
 * hide the outer one from the controls.
 */
const { field, wrapper, ownAttrs } = useOwnField(() => ({ error: props.error, invalid: props.invalid, disabled: props.disabled }))

// The group stacks its fields on a fixed gap that a tighter form has to close.
const ui = useUi<AddressInputPart>(
  "addressInput",
  () => ({
    root: "flex flex-col gap-3",
    line: "flex items-stretch gap-2",
    search: "min-w-0 flex-1",
    mapButton: "",
    cityRow: "grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]",
    mapRow: "flex items-center gap-2",
    coords: "text-xs text-muted",
    preview: "mt-3 min-h-5 text-sm",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <LpContextMenu :items="groupMenu" :touch="false">
  <div
    role="group"
    :aria-labelledby="field.labelId"
    :aria-invalid="field.invalid || undefined"
    :class="rootClass"
    data-lp-address-input
    data-part="root"
    v-bind="rest"
    :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)">
    <LpFormField :label="text.line">
      <!-- Typing is the fast path and stands on its own; the map is one button
           away for when an address is easier pointed at than spelled. -->
      <div :class="ui.line" data-part="line">
        <LpAutocomplete
          :class="ui.search"
          data-part="search"
          :model-value="value.line"
          :options="lineSuggestions.options.value"
          :loading="lineSuggestions.loading.value"
          :filter="false"
          :min-chars="minChars"
          :disabled="field.disabled"
          :invalid="field.invalid"
          :size="size"
          :placeholder="text.linePlaceholder"
          :empty-text="text.noSuggestions"
          :loading-text="text.searching"
          icon="lucide:map-pin"
          :menu="menu"
          :menu-items="groupMenu"
          @update:model-value="(next: string) => { edit({ line: next }); lineSuggestions.query(next) }"
          @select="onLineSelect"
        />
        <!-- The row's gap rides inside the fold (pulled back by the negative
             margin), so the search field widens smoothly to the very end. -->
        <LpCollapse :open="!hideMap" axis="width" class="-ms-2 flex shrink-0">
          <div class="flex shrink-0 ps-2">
            <LpButton
              variant="soft"
              :size="size"
              square
              :class="ui.mapButton"
              data-part="mapButton"
              :disabled="field.disabled"
              :title="text.pickOnMap"
              :aria-label="text.pickOnMap"
              @click="mapOpen = true"
            >
              <LpIcon name="lucide:map" :size="16" />
            </LpButton>
          </div>
        </LpCollapse>
      </div>
    </LpFormField>

    <LpInput
      v-if="secondLine"
      :model-value="value.line2 ?? ''"
      :label="text.secondLine"
      :placeholder="text.secondLinePlaceholder"
      :disabled="field.disabled"
      :invalid="field.invalid"
      :size="size"
      autocomplete="address-line2"
      :menu="menu"
      :menu-items="groupMenu"
      @update:model-value="(next: string) => patch({ line2: next })"
    />

    <div :class="ui.cityRow" data-part="cityRow">
      <LpFormField :label="text.city">
        <LpAutocomplete
          :model-value="value.city"
          :options="citySuggestions.options.value"
          :loading="citySuggestions.loading.value"
          :filter="false"
          :min-chars="minChars"
          :disabled="field.disabled"
          :invalid="field.invalid"
          :size="size"
          :placeholder="text.cityPlaceholder"
          :empty-text="text.noSuggestions"
          :loading-text="text.searching"
          :menu="menu"
          :menu-items="groupMenu"
          @update:model-value="(next: string) => { edit({ city: next }); citySuggestions.query(next) }"
          @select="onCitySelect"
        />
      </LpFormField>

      <LpInput
        :model-value="value.postalCode"
        :label="text.postalCode"
        :placeholder="text.postalCodePlaceholder"
        :disabled="field.disabled"
        :invalid="field.invalid"
        :size="size"
        autocomplete="postal-code"
        :menu="menu"
        :menu-items="groupMenu"
        @update:model-value="(next: string) => edit({ postalCode: next })"
      />
    </div>

    <LpFormField :label="text.country">
      <LpSelect
        :model-value="value.country"
        :options="countryOptions"
        :placeholder="text.countryPlaceholder"
        :search-placeholder="text.countrySearch"
        :disabled="field.disabled"
        :invalid="field.invalid"
        :size="size"
        searchable
        @update:model-value="(next) => edit({ country: String(next ?? '') })"
      />
    </LpFormField>

    <!-- The group's gap above the row folds with it, for the same reason. -->
    <LpCollapse :open="!hideMap" class="-mt-3">
      <div class="pt-3">
        <div :class="ui.mapRow" data-part="mapRow">
          <LpButton variant="soft" :size="size === 'lg' ? 'md' : 'sm'" :disabled="field.disabled" @click="mapOpen = true">
            <LpIcon name="lucide:map" :size="15" />
            {{ text.pickOnMap }}
          </LpButton>
          <span v-if="value.lat != null && value.lon != null" :class="ui.coords" data-part="coords">
            {{ value.lat.toFixed(5) }}, {{ value.lon.toFixed(5) }}
          </span>
        </div>
      </div>
    </LpCollapse>

    <LpModal v-model:open="mapOpen" :title="text.mapTitle" size="2xl">
      <!--
        Replace the whole picker with your own map. The slot gets the current
        point and a setter that runs the same reverse lookup the built-in map
        does, so a Leaflet or MapLibre implementation only has to report clicks.
      -->
      <slot name="map" :point="point" :set-point="onPick" :tiles="tiles">
        <LpMapPicker :model-value="point" :tiles="tiles" @update:model-value="onPick" />
      </slot>

      <p :class="[ui.preview, resolved || resolving ? 'text-ink' : 'text-muted']" data-part="preview">
        {{ preview }}
      </p>

      <template #footer>
        <LpButton variant="ghost" @click="mapOpen = false">{{ text.cancel }}</LpButton>
        <LpButton :disabled="!point" @click="confirmPoint">{{ text.use }}</LpButton>
      </template>
    </LpModal>
  </div>
  </LpContextMenu>
  </FieldWrapper>
</template>
