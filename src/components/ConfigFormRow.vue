<script setup lang="ts">
/*
 * One field of LpConfigForm: the label with the raw key, the kit control its
 * type calls for inside an LpFormField, and around it what the form knows
 * about the value (modified from the default, managed elsewhere, different
 * in force, when it applies, where the description came from).
 *
 * The control is picked from the value in the file, never from the edit, so it
 * cannot change under the typing; a value the type cannot read gets the raw
 * text box, which loses nothing.
 */
import { computed, defineAsyncComponent, defineComponent, ref, watch } from "vue"
import { detachField } from "../composables/useField"
import HighlightText from "./HighlightText.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpFormField from "./LpFormField.vue"
import LpIcon from "./LpIcon.vue"
import LpInput from "./LpInput.vue"
import LpMcTextInput from "./LpMcTextInput.vue"
import LpLink from "./LpLink.vue"
import LpNumberField from "./LpNumberField.vue"
import LpSwitch from "./LpSwitch.vue"
import LpTooltip from "./LpTooltip.vue"
import { highlightParts } from "./commandSearch"
import { fillLabel } from "./menuText"
import {
  configControlOf,
  configFieldId,
  configFieldLabel,
  configKey,
  configValueEquals,
  formatConfigValue,
  isModified,
  listToStrings,
  mapRowsError,
  mapToRows,
  parseConfigBool,
  parseConfigNumber,
  rowsToMap,
  sameConfigValue,
  stringsToList,
  validateConfigValue,
  type ConfigField,
  type ConfigFormLabels,
  type ConfigFormPart,
  type ConfigMapRow,
} from "./configForm"

// The heavier controls load when a field first needs one: a form of switches
// and numbers never fetches the select's virtual list or the repeater.
const LpSelect = defineAsyncComponent(() => import("./LpSelect.vue"))
const LpSegmented = defineAsyncComponent(() => import("./LpSegmented.vue"))
const LpTagsInput = defineAsyncComponent(() => import("./LpTagsInput.vue"))
const LpRepeater = defineAsyncComponent(() => import("./LpRepeater.vue"))

/*
 * A map's key and value boxes are fields of their own, not the row's: without
 * this each would take the row field's id and label.
 */
const OwnFields = defineComponent({
  setup(_, { slots }) {
    detachField()
    return () => slots.default?.()
  },
})

const props = defineProps<{
  field: ConfigField
  /** The value shown: the edit, or the value in the file. */
  value: unknown
  /** Differs from the value in the file. */
  changed: boolean
  disabled: boolean
  terms: readonly string[]
  text: ConfigFormLabels
  ui: Record<ConfigFormPart, string>
}>()

const emit = defineEmits<{
  (e: "update", value: unknown): void
  (e: "reset"): void
}>()

const id = computed(() => configFieldId(props.field.path))
const key = computed(() => configKey(props.field.path))
const label = computed(() => configFieldLabel(props.field))
const control = computed(() => configControlOf(props.field))
const readOnly = computed(() => props.disabled || !!props.field.managed)
const hasDefault = computed(() => props.field.default !== undefined)
const modified = computed(() => isModified(props.field, props.value))
const canReset = computed(() => modified.value && !readOnly.value)

const mark = (value: string) => (props.terms.length ? highlightParts(value, props.terms) : value)

// ── the control's value, read as it wants it ──────────────────────────

const boolValue = computed(() => parseConfigBool(props.value) ?? false)
const numberValue = computed(() => parseConfigNumber(props.value) ?? null)
const textValue = computed(() => (typeof props.value === "string" ? props.value : formatConfigValue(props.value)))
const isInt = computed(() => props.field.type === "int")
// Config files are not written in the reader's locale: "0.5", never "0,5", and no grouping.
const numberFormat = computed<Intl.NumberFormatOptions>(() => ({ useGrouping: false, maximumFractionDigits: isInt.value ? 0 : 10 }))

const defaultBool = computed(() => parseConfigBool(props.field.default))
const defaultNumber = computed(() => parseConfigNumber(props.field.default) ?? undefined)
const defaultText = computed(() => (hasDefault.value ? formatConfigValue(props.field.default) : undefined))

/** The choices, with the value in the file among them even when the catalogue does not know it. */
const choices = computed(() => {
  const list = (props.field.options ?? []).map((o) => ({ value: o.value, label: o.label ?? o.value, description: o.description }))
  const current = textValue.value
  if (current && control.value !== "search" && !list.some((o) => o.value === current)) list.push({ value: current, label: current, description: undefined })
  return list
})
const picked = computed(() => {
  const current = textValue.value
  if (!current) return null
  const known = props.field.options?.find((o) => o.value === current)
  return { label: known?.label ?? current }
})
async function loadChoices(query: string) {
  const found = await props.field.search!(query)
  return found.map((o) => ({ value: o.value, label: o.label ?? o.value, description: o.description }))
}

const tags = computed(() => listToStrings(props.value))

// A map is edited as rows kept here, so a row keeps its identity (and its
// focus) while it is typed into; the value only replaces them when it says
// something the rows do not (a reset, a reload).
const rows = ref<ConfigMapRow[]>(mapToRows(props.value))
watch(
  () => props.value,
  (value) => {
    if (control.value === "map" && !configValueEquals(rowsToMap(rows.value, props.field.value), value ?? {})) rows.value = mapToRows(value)
  },
)
watch(
  rows,
  (next) => {
    if (control.value !== "map") return
    const map = rowsToMap(next, props.field.value)
    if (!configValueEquals(map, props.value ?? {})) emit("update", map)
  },
  { deep: true },
)
const newRow = (): ConfigMapRow => ({ key: "", value: "" })

const error = computed(() => (control.value === "map" ? mapRowsError(rows.value, props.text) : undefined) ?? validateConfigValue(props.field, props.value, props.text))

// ── what the form knows about the value ───────────────────────────────

const note = computed(() => props.field.descriptionNote)
const machine = computed(() => !!note.value?.machine && !note.value.reviewed)
const machineTip = computed(() => (note.value?.original ? fillLabel(props.text.original, { text: note.value.original }) : props.text.machine))
const sourceText = computed(() => (note.value ? fillLabel(props.text.source, { source: note.value.source, licence: note.value.licence }) : ""))

const MANAGED = { settings: "managedSettings", system: "managedSystem", operator: "managedOperator" } as const
const managedText = computed(() => (props.field.managed ? props.text[MANAGED[props.field.managed.by]] : ""))

const differs = computed(() => props.field.effective !== undefined && !sameConfigValue(props.field, props.field.effective, props.field.value))
const effectiveText = computed(() => fillLabel(props.text.effective, { value: formatConfigValue(props.field.effective) || props.text.empty }))

const resetTip = computed(() => fillLabel(props.text.resetToDefault, { value: formatConfigValue(props.field.default) || props.text.empty }))

const FADE = "animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none"
</script>

<template>
  <div
    :class="ui.row"
    data-part="row"
    :data-config-row="id"
    :data-config-key="key"
    :data-changed="changed ? '' : undefined"
    :data-managed="field.managed ? field.managed.by : undefined"
    data-lp-context-row
  >
    <LpFormField :error="error" :disabled="readOnly">
      <template #label>
        <span :class="ui.name" data-part="name"><HighlightText :text="mark(label)" /></span>
      </template>
      <template #label-end>
        <span class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <code :class="ui.key" data-part="key"><HighlightText :text="mark(key)" /></code>
          <span :class="ui.badges" data-part="badges">
            <LpBadge v-if="modified" size="sm" tone="brand" :class="FADE" data-config-modified>{{ text.modified }}</LpBadge>
            <LpBadge v-if="field.apply" size="sm" tone="neutral" :data-config-apply="field.apply">
              <LpIcon :name="field.apply === 'live' ? 'lucide:zap' : 'lucide:rotate-cw'" :size="11" />
              {{ field.apply === "live" ? text.applyLive : text.applyRestart }}
            </LpBadge>
            <LpTooltip v-if="field.managed" :content="field.managed.reason" :disabled="!field.managed.reason">
              <LpLink v-if="field.managed.href" :href="field.managed.href" tone="ink" class="rounded-pill" data-config-managed>
                <LpBadge size="sm" tone="warning"><LpIcon name="lucide:lock" :size="11" />{{ managedText }}</LpBadge>
              </LpLink>
              <span v-else tabindex="0" class="rounded-pill outline-none focus-visible:ring-2 focus-visible:ring-ring" data-config-managed>
                <LpBadge size="sm" tone="warning"><LpIcon name="lucide:lock" :size="11" />{{ managedText }}</LpBadge>
              </span>
            </LpTooltip>
            <LpTooltip v-if="canReset" :content="resetTip" label>
              <LpButton variant="ghost" size="xs" square :class="[ui.reset, FADE]" data-part="reset" @click="emit('reset')">
                <LpIcon name="lucide:rotate-ccw" :size="14" />
              </LpButton>
            </LpTooltip>
          </span>
        </span>
      </template>

      <!-- A secret: masked, read-only; its value never reaches the page. -->
      <LpInput v-if="field.managed?.secret" model-value="••••••••" :aria-label="text.secretValue" disabled :ui="{ input: 'font-mono' }" data-config-secret />
      <LpSwitch
        v-else-if="control === 'switch'"
        :model-value="boolValue"
        :disabled="readOnly"
        :default-value="defaultBool"
        @update:model-value="emit('update', $event)"
      />
      <LpNumberField
        v-else-if="control === 'number'"
        :model-value="numberValue"
        :min="field.min"
        :max="field.max"
        :step="field.step ?? (isInt ? 1 : undefined)"
        :step-snapping="isInt"
        :format-options="numberFormat"
        locale="en-US"
        :disabled="readOnly"
        :default-value="defaultNumber"
        @update:model-value="emit('update', $event)"
      />
      <LpSegmented
        v-else-if="control === 'segmented'"
        :model-value="textValue"
        :options="choices"
        size="sm"
        :disabled="readOnly"
        :default-value="defaultText"
        @update:model-value="emit('update', $event)"
      />
      <LpSelect
        v-else-if="control === 'select'"
        :model-value="textValue"
        :options="choices"
        :disabled="readOnly"
        :default-value="defaultText"
        @update:model-value="emit('update', $event)"
      />
      <LpSelect
        v-else-if="control === 'search'"
        :model-value="textValue"
        :options="choices"
        :load="field.search ? loadChoices : undefined"
        :selected="picked"
        searchable
        :virtual="true"
        :disabled="readOnly"
        :default-value="defaultText"
        @update:model-value="emit('update', $event)"
      />
      <LpTagsInput
        v-else-if="control === 'tags'"
        :model-value="tags"
        :options="field.options"
        :disabled="readOnly"
        @update:model-value="emit('update', stringsToList($event, field.value))"
      />
      <LpRepeater v-else-if="control === 'map'" v-model="rows" :create-item="newRow" :disabled="readOnly">
        <template #default="{ item, disabled: off }">
          <OwnFields>
            <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
              <LpInput v-model="item.key" size="sm" :aria-label="text.mapKey" :placeholder="text.mapKey" :disabled="off" :ui="{ input: 'font-mono' }" spellcheck="false" />
              <LpInput v-model="item.value" size="sm" :aria-label="text.mapValue" :placeholder="text.mapValue" :disabled="off" :ui="{ input: 'font-mono' }" spellcheck="false" />
            </div>
          </OwnFields>
        </template>
      </LpRepeater>
      <LpMcTextInput
        v-else-if="control === 'mctext'"
        :model-value="textValue"
        :markup="field.markup!"
        :disabled="readOnly"
        :placeholder="defaultText"
        data-config-mctext
        @update:model-value="emit('update', $event)"
      />
      <LpInput
        v-else-if="control === 'text'"
        :model-value="textValue"
        :disabled="readOnly"
        :default-value="defaultText"
        spellcheck="false"
        @update:model-value="emit('update', $event)"
      />
      <LpInput
        v-else
        :model-value="textValue"
        :disabled="readOnly"
        :default-value="defaultText"
        :ui="{ input: 'font-mono' }"
        spellcheck="false"
        data-config-raw
        @update:model-value="emit('update', $event)"
      />

      <template v-if="field.description" #hint>
        <span :class="ui.hint" data-part="hint"><HighlightText :text="mark(field.description)" /></span>
        <LpTooltip v-if="machine" :content="machineTip">
          <span
            tabindex="0"
            class="ms-1.5 inline-flex items-center gap-1 rounded-pill align-middle text-[11px] text-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
            data-config-machine
          ><LpIcon name="lucide:languages" :size="11" />{{ text.machine }}</span>
        </LpTooltip>
      </template>
    </LpFormField>

    <p v-if="note" :class="ui.source" data-part="source">
      <LpLink :href="note.href" external tone="muted">{{ sourceText }}</LpLink>
      <template v-if="note.upstreamVersion"> · {{ fillLabel(text.version, { version: note.upstreamVersion }) }}</template>
    </p>
    <p v-if="differs" :class="ui.effective" data-part="effective">
      <LpIcon name="lucide:triangle-alert" :size="13" class="shrink-0" />
      <span>{{ effectiveText }}</span>
    </p>
  </div>
</template>
