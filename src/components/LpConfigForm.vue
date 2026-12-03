<script lang="ts">
// The consumer's `class` is merged into the root's own rather than appended to
// it, so opt out of the automatic pass-through that would add it a second
// time, unmerged.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A structured editor for a configuration file: each key a field of its type
 * (a switch, a number, a choice, a list, a map, or the raw text for what the
 * catalogue does not know), grouped into folding sections, with a filter, a
 * count of what changed and a way back.
 *
 * The form holds the edits, not the file: `v-model:values` is the record of
 * changed values only, keyed by `configFieldId(path)` (the path as JSON, so a
 * dot inside a YAML key cannot collide), and `change` says each edit with the
 * field's path. An edit back to the file's value drops out of the record, and
 * so does one the file catches up with when `fields` is handed in again after
 * a save.
 *
 * A thousand keys stay quick: a closed section renders nothing, an open one
 * renders its first rows and the next as they scroll near, and the filter
 * runs on a short pause after typing over text read once per field.
 *
 * Right-click on a row (Shift+F10 or the menu key from inside it): Copy key,
 * Copy value, Reset to default, and Open where it is set for a managed field.
 * "/" anywhere outside a text field goes to the filter.
 */
import { computed, reactive, ref, watch, type Directive } from "vue"
import ConfigFormRow from "./ConfigFormRow.vue"
import LpButton from "./LpButton.vue"
import LpDisclosure from "./LpDisclosure.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpInput from "./LpInput.vue"
import LpKeys from "./LpKeys.vue"
import { fillLabel } from "./menuText"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { nodeWindow } from "../composables/realm"
import { useHotkeys } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import {
  CONFIG_FORM_LABELS,
  configFieldId,
  configFieldLabel,
  configKey,
  filterTerms,
  formatConfigValue,
  groupConfigSections,
  isModified,
  matchesConfigField,
  pruneConfigChanges,
  withConfigChange,
  type ConfigField,
  type ConfigFormLabels,
  type ConfigFormPart,
  type ConfigSection,
} from "./configForm"

const props = withDefaults(
  defineProps<{
    /** The keys, in the order they are listed; `section` groups them. */
    fields: ConfigField[]
    /** Every field read-only. */
    disabled?: boolean
    /**
     * Which sections start open: "all", "none", or their names (the unnamed group is `""`). By
     * default all of them up to 150 fields, and only the first above that.
     * While the filter has text, every section with a match is open.
     */
    defaultOpen?: "all" | "none" | string[]
    labels?: Partial<ConfigFormLabels>
    /**
     * Classes for the parts: root, toolbar (the filter and the summary),
     * filter, summary ("N changed" and Reset all), section, row (one field),
     * name (the field's label), key (the raw key), badges, reset (a field's reset button), hint,
     * source (where the description came from), effective (the in-force
     * warning), more (Show more), empty (nothing matches).
     */
    ui?: UiOverrides<ConfigFormPart>
  }>(),
  { disabled: false, defaultOpen: undefined },
)

/** The filter's text. */
const filter = defineModel<string>("filter", { default: "" })
/** The changed values only, keyed by `configFieldId(path)`. */
const values = defineModel<Record<string, unknown>>("values", { default: () => ({}) })

const emit = defineEmits<{
  /** A field was edited; `value` is what it holds now. */
  (e: "change", path: string[], value: unknown): void
  /** A field was put back to its default (a `change` comes with it). */
  (e: "reset", path: string[]): void
}>()

const text = useLabels<ConfigFormLabels>("configForm", CONFIG_FORM_LABELS, () => props.labels)

const ui = useUi<ConfigFormPart>(
  "configForm",
  () => ({
    root: "flex min-w-0 flex-col gap-3",
    toolbar: "flex flex-wrap items-center gap-x-3 gap-y-2",
    filter: "min-w-48 flex-1",
    summary: "flex min-h-8 items-center gap-2 text-sm text-muted empty:-ms-3", // an empty summary stays (it is the live region) but takes back the gap it would leave
    section: "min-w-0",
    row:
      "relative px-3 py-3 [content-visibility:auto] [contain-intrinsic-size:auto_7rem] before:absolute before:inset-y-3 before:start-0 before:w-0.5 before:rounded-full before:bg-brand before:opacity-0 before:transition-opacity before:duration-[var(--duration-medium)] before:ease-[var(--ease-emphasized)] data-[changed]:before:opacity-100 motion-reduce:before:transition-none",
    name: "",
    key: "min-w-0 truncate font-mono text-xs text-muted",
    badges: "ms-auto flex shrink-0 flex-wrap items-center gap-1.5",
    reset: "size-6 text-muted hover:text-ink",
    hint: "",
    source: "pt-1 text-[11px] text-muted",
    effective: "mt-2 flex items-start gap-1.5 rounded-control border border-accent/30 bg-accent/10 px-2 py-1 text-xs text-ink",
    more: "mx-3 my-2 self-start",
    empty: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// ── filter ─────────────────────────────────────────────────────────────

/** The filter as applied: a short pause after typing, at once when cleared. */
const query = ref(filter.value ?? "")
let pause: ReturnType<typeof setTimeout> | undefined
watch(filter, (value = "") => {
  clearTimeout(pause)
  if (!value.trim()) query.value = value
  else pause = setTimeout(() => (query.value = value), 140)
})
const terms = computed(() => filterTerms(query.value))
const visible = computed(() => (terms.value.length ? props.fields.filter((field) => matchesConfigField(field, terms.value)) : props.fields))
const sections = computed(() => groupConfigSections(visible.value))

// ── values ─────────────────────────────────────────────────────────────

const ids = new WeakMap<ConfigField, string>()
function idOf(field: ConfigField): string {
  let id = ids.get(field)
  if (id === undefined) ids.set(field, (id = configFieldId(field.path)))
  return id
}
const byId = computed(() => new Map(props.fields.map((field) => [idOf(field), field])))

/** The record as handed in; a bound `undefined` reads as no changes. */
const changes = computed<Record<string, unknown>>(() => values.value ?? {})
const has = (id: string) => Object.prototype.hasOwnProperty.call(changes.value, id)
const shownValue = (field: ConfigField) => (has(idOf(field)) ? changes.value[idOf(field)] : field.value)

// Handed in again (after a save, a reload), the file may already say what an edit said.
watch(
  () => props.fields,
  (fields) => {
    const next = pruneConfigChanges(fields, changes.value)
    if (next !== changes.value) values.value = { ...next }
  },
)

const changedCount = computed(() => Object.keys(changes.value).length)
const changedIn = (section: ConfigSection) => section.fields.some((field) => has(idOf(field)))

function edit(field: ConfigField, value: unknown) {
  values.value = withConfigChange(changes.value, field, value)
  emit("change", field.path, value)
}

function resetToDefault(field: ConfigField) {
  if (field.default === undefined || field.managed || props.disabled) return
  edit(field, field.default)
  emit("reset", field.path)
}

/** Every edit back to the file's value. */
function resetAll() {
  const changed = Object.keys(changes.value)
  values.value = {}
  for (const id of changed) {
    const field = byId.value.get(id)
    if (field) emit("change", field.path, field.value)
  }
}

// ── sections ───────────────────────────────────────────────────────────

const AUTO_OPEN_UP_TO = 150
const toggled = reactive(new Map<string, boolean>())
const toggledWhileFiltering = reactive(new Map<string, boolean>())

function isOpen(section: ConfigSection, index: number): boolean {
  if (terms.value.length) return toggledWhileFiltering.get(section.name) ?? true
  const own = toggled.get(section.name)
  if (own !== undefined) return own
  const start = props.defaultOpen
  if (start === "all" || start === "none") return start === "all"
  if (Array.isArray(start)) return start.includes(section.name)
  return props.fields.length <= AUTO_OPEN_UP_TO || index === 0
}
function toggle(section: ConfigSection, open: boolean) {
  ;(terms.value.length ? toggledWhileFiltering : toggled).set(section.name, open)
}

/** Rows rendered per step of a long section. */
const STEP = 40
const shown = reactive(new Map<string, number>())
const limitOf = (section: ConfigSection) => shown.get(section.name) ?? STEP
function more(section: ConfigSection) {
  shown.set(section.name, limitOf(section) + STEP)
}

watch(query, () => {
  toggledWhileFiltering.clear()
  shown.clear()
})

/*
 * Show more, pressed by itself as it scrolls near: each render of the button
 * (keyed by the count) watches once, so a step that still leaves it in view
 * takes the next one at once.
 */
const vNear: Directive<HTMLElement, () => void> = {
  mounted(el, binding) {
    const View = nodeWindow(el).IntersectionObserver
    if (!View) return
    const watcher = new View(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          watcher.disconnect()
          binding.value()
        }
      },
      { rootMargin: "400px 0px" },
    )
    watcher.observe(el)
    ;(el as HTMLElement & { _lpNear?: IntersectionObserver })._lpNear = watcher
  },
  unmounted(el) {
    ;(el as HTMLElement & { _lpNear?: IntersectionObserver })._lpNear?.disconnect()
  },
}

// ── keys and the menu ──────────────────────────────────────────────────

const filterInput = ref<InstanceType<typeof LpInput> | null>(null)
useHotkeys(() => [
  {
    key: "/",
    help: { group: text.value.shortcutGroup, label: text.value.filter, combo: "/" },
    handler: () => {
      if (!filterInput.value) return false
      filterInput.value.focus()
      filterInput.value.select()
    },
  },
])

const rowMenu = useMenuHost<{ field: ConfigField; row: Element }>(
  (event) => {
    const row = menuTarget(event)?.closest("[data-config-row]")
    const field = row && byId.value.get(row.getAttribute("data-config-row") ?? "")
    return field && row ? { field, row } : null
  },
  (items, { field, row }) => {
    const value = shownValue(field)
    const list: ContextMenuItemDef[] = [
      items.copyItem(configKey(field.path), text.value.copyKey),
      { ...items.copyItem(() => formatConfigValue(shownValue(field)), text.value.copyValue), disabled: !!field.managed?.secret },
      items.resetItem(() => resetToDefault(field), field.default === undefined || !!field.managed || props.disabled || !isModified(field, value)),
    ]
    if (field.managed?.href) {
      list.push({
        label: text.value.openManaged,
        icon: "lucide:external-link",
        separatorBefore: true,
        // The badge's own link, so an app's router takes it.
        onSelect: () => row.querySelector<HTMLElement>("a[data-config-managed]")?.click(),
      })
    }
    return { title: configFieldLabel(field), subtitle: configKey(field.path), items: list }
  },
)

defineExpose({
  /** Focus the filter. */
  focusFilter: () => filterInput.value?.focus(),
  /** Put every edit back. */
  resetAll,
})
</script>

<template>
  <div :class="rootClass" v-bind="rest" data-lp-config-form data-part="root" @contextmenu="rowMenu.onContextMenu">
    <div :class="ui.toolbar" data-part="toolbar">
      <div :class="ui.filter" data-part="filter">
      <LpInput
        ref="filterInput"
        v-model="filter"
        type="search"
        icon="lucide:search"
        size="sm"
        clearable
        :placeholder="text.filterPlaceholder"
        :aria-label="text.filter"
        aria-keyshortcuts="/"
      >
        <template v-if="!filter" #trailing>
          <LpKeys combo="/" size="sm" class="me-1.5" aria-hidden="true" />
        </template>
      </LpInput>
      </div>
      <div :class="ui.summary" data-part="summary" aria-live="polite">
        <template v-if="changedCount">
          <span class="animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none" data-config-changed>{{ fillLabel(text.changed, { count: changedCount }) }}</span>
          <LpButton variant="ghost" size="sm" icon="lucide:undo-2" :disabled="disabled" @click="resetAll">{{ text.resetAll }}</LpButton>
        </template>
      </div>
    </div>

    <section
      v-for="(section, index) in sections"
      :key="section.name"
      :class="ui.section"
      data-part="section"
      :data-config-section="section.name"
    >
      <LpDisclosure
        :open="isOpen(section, index)"
        :ui="{ body: 'flex flex-col gap-0 divide-y divide-line px-0 pt-0 pb-0' }"
        @update:open="toggle(section, $event)"
      >
        <template #trigger>
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate">{{ section.name || text.general }}</span>
            <span class="shrink-0 text-xs font-normal text-muted">{{ fillLabel(text.count, { count: section.fields.length }) }}</span>
            <span
              v-if="changedIn(section)"
              class="size-1.5 shrink-0 rounded-full bg-brand animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none"
              aria-hidden="true"
            />
          </span>
        </template>
        <ConfigFormRow
          v-for="field in section.fields.slice(0, limitOf(section))"
          :key="idOf(field)"
          :field="field"
          :value="shownValue(field)"
          :changed="has(idOf(field))"
          :disabled="disabled"
          :terms="terms"
          :text="text"
          :ui="ui"
          @update="edit(field, $event)"
          @reset="resetToDefault(field)"
        />
        <LpButton
          v-if="section.fields.length > limitOf(section)"
          :key="limitOf(section)"
          v-near="() => more(section)"
          variant="ghost"
          size="sm"
          :class="ui.more"
          data-part="more"
          @click="more(section)"
        >{{ fillLabel(text.showMore, { count: section.fields.length - limitOf(section) }) }}</LpButton>
      </LpDisclosure>
    </section>

    <LpEmptyState
      v-if="!sections.length && terms.length"
      compact
      icon="lucide:search-x"
      :title="fillLabel(text.noMatches, { query: query.trim() })"
      :class="ui.empty"
      data-part="empty"
    />

    <LazyMenu v-if="rowMenu.wanted.value" v-bind="rowMenu.props" />
  </div>
</template>
