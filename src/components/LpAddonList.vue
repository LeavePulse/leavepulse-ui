<script lang="ts">
/** The list's parts, for its `ui` prop, `lpConfig({ ui: { addonList } })` and `[data-part]` CSS. */
export type AddonListPart = "root" | "toolbar" | "name" | "bulk"
</script>

<script setup lang="ts">
/*
 * The add-ons in place, on LpTable: each with its switch, its version, an
 * Update when the catalogue has a newer one, and Remove (asked first through
 * the kit's confirm, so mount LpConfirmHost or LpApp). A file placed by hand
 * (`source: "manual"`) carries a "Placed by hand" badge and no Update or
 * Remove: the catalogue did not put it there and does not manage it.
 *
 *   <LpAddonList :addons="installed" @toggle="setEnabled" @update="update"
 *     @remove="remove" @bulk-update="updateMany" @bulk-enable="setMany" />
 *
 * Rows can be selected for bulk actions (Update, Enable, Disable); "Update
 * all" in the toolbar takes every update on offer. Every row has a right-click
 * menu (Shift+F10 on the focused row) with the same actions and Copy name.
 * The table's own keys, sorting, source filter and layouts come with it.
 *
 * A host that cannot switch add-ons on and off passes `toggleable: false`:
 * the On column, Enable / Disable and the bulk Enable / Disable go. A host
 * that applies changes at the next start sets each add-on's `state`; a
 * pending, removing or failed one carries a badge after its name, and a
 * removing one is dimmed with its Update and Remove held.
 */
import { computed } from "vue"
import { confirm } from "./confirm"
import { useClipboard } from "../composables/useClipboard"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import {
  ADDON_LABELS,
  addonInitials,
  addonKey,
  addonLocked,
  addonsByKey,
  addonStateBadge,
  updatableAddons,
  type AddonLabels,
  type AddonRef,
  type AddonVersionRef,
  type InstalledAddon,
} from "./addons"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpAvatar from "./LpAvatar.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpSwitch from "./LpSwitch.vue"
import LpTable, { type TableColumn } from "./LpTable.vue"
import LpTooltip from "./LpTooltip.vue"
import { fillLabel, joinMenus } from "./menuText"

type RowKey = string | number

const props = withDefaults(
  defineProps<{
    addons?: InstalledAddon[]
    loading?: boolean
    /** Add-ons with an action under way: their controls wait. */
    busy?: AddonRef[]
    /** Rows can be selected for bulk actions. Default true. */
    selectable?: boolean
    /** Ask before Remove. Default true. */
    confirmRemove?: boolean
    /**
     * Add-ons can be switched on and off. Default true. False drops the On
     * column, Enable / Disable from the row menu and the bulk Enable / Disable.
     */
    toggleable?: boolean
    /**
     * How the Source column and its filter name an add-on's source ("hangar" ->
     * "Hangar"). Called for every row, hand-placed ones included; an empty
     * string keeps the default: "Placed by hand", else the provider as given
     * (and Catalogue / Placed by hand in the filter).
     */
    sourceLabel?: (addon: InstalledAddon) => string
    /** The app's own right-click entries for a row. */
    rowMenu?: (addon: InstalledAddon) => ContextMenuItemDef[]
    /** Remember sorting, columns and layout under this key (LpTable `persist`). */
    persist?: string
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, toolbar, name, bulk. */
    ui?: UiOverrides<AddonListPart>
  }>(),
  { addons: () => [], busy: () => [], selectable: true, confirmRemove: true, toggleable: true },
)

const selected = defineModel<RowKey[]>("selected", { default: () => [] })

const emit = defineEmits<{
  (e: "toggle", ref: AddonRef, enabled: boolean): void
  (e: "update", ref: AddonRef, to: AddonVersionRef): void
  (e: "remove", ref: AddonRef): void
  (e: "bulkUpdate", items: { ref: AddonRef; to: AddonVersionRef }[]): void
  (e: "bulkEnable", refs: AddonRef[], enabled: boolean): void
}>()

defineSlots<{
  /** Extra controls in the toolbar, before Update all. */
  toolbar?(): unknown
}>()

const l = useLabels("addons", ADDON_LABELS as AddonLabels, () => props.labels)
const { copy } = useClipboard()

interface Row extends Record<string, unknown> {
  key: string
  name: string
  version: string
  source: string
  enabled: boolean
  addon: InstalledAddon
}

const ownSource = (addon: InstalledAddon) => props.sourceLabel?.(addon) || ""
const sourceText = (addon: InstalledAddon) => ownSource(addon) || (addon.source === "manual" ? l.value.manual : addon.ref.provider)

const rows = computed<Row[]>(() =>
  props.addons.map((addon) => ({
    key: addonKey(addon.ref),
    name: addon.name,
    version: addon.version,
    // With the app's own names the filter lists them; without, Catalogue / Placed by hand.
    source: ownSource(addon) || addon.source,
    enabled: addon.enabled,
    addon,
  })),
)

const busyKeys = computed(() => new Set(props.busy.map(addonKey)))
const isBusy = (addon: InstalledAddon) => busyKeys.value.has(addonKey(addon.ref))
/** Busy, or on its way out at the next start: its controls wait. */
const isHeld = (addon: InstalledAddon) => isBusy(addon) || addonLocked(addon)
const stateBadge = (addon: InstalledAddon) => {
  const badge = addonStateBadge(addon)
  return badge && { tone: badge.tone, text: l.value[badge.label] }
}
const updatable = computed(() => updatableAddons(props.addons))
const picked = computed(() => addonsByKey(props.addons, selected.value))
const pickedUpdatable = computed(() => updatableAddons(picked.value))

const columns = computed<TableColumn<Row>[]>(() => [
  { key: "name", label: l.value.name, sortable: true },
  { key: "version", label: l.value.version, width: "11rem", sortable: true, hideBelow: 420 },
  {
    key: "source",
    label: l.value.source,
    width: "9rem",
    sortable: true,
    filterable: true,
    hideBelow: 560,
    valueLabel: props.sourceLabel
      ? undefined
      : (value) => (value === "manual" ? l.value.manual : l.value.catalogue),
  },
  ...(props.toggleable
    ? [{ key: "enabled", label: l.value.enabled, width: "4.5rem", align: "center", alwaysVisible: true } satisfies TableColumn<Row>]
    : []),
  { key: "actions", label: "", width: "7rem", align: "right", alwaysVisible: true },
])

function toggle(addon: InstalledAddon, value?: boolean) {
  if (!props.toggleable || isHeld(addon)) return
  emit("toggle", addon.ref, value ?? !addon.enabled)
}

function update(addon: InstalledAddon) {
  if (addon.source !== "catalog" || !addon.updateAvailable || isHeld(addon)) return
  emit("update", addon.ref, addon.updateAvailable)
}

async function remove(addon: InstalledAddon) {
  if (addon.source !== "catalog" || isHeld(addon)) return
  if (props.confirmRemove) {
    const ok = await confirm({
      title: fillLabel(l.value.removeConfirm, { name: addon.name }),
      description: l.value.removeConfirmHint,
      danger: true,
      icon: "lucide:trash-2",
      confirmLabel: l.value.remove,
    })
    if (!ok) return
  }
  emit("remove", addon.ref)
}

function updateMany(list: InstalledAddon[]) {
  const items = updatableAddons(list).map((a) => ({ ref: a.ref, to: a.updateAvailable! }))
  if (items.length) emit("bulkUpdate", items)
}

function enableMany(list: InstalledAddon[], enabled: boolean) {
  if (!props.toggleable) return
  const refs = list.filter((a) => a.enabled !== enabled && !addonLocked(a)).map((a) => a.ref)
  if (refs.length) emit("bulkEnable", refs, enabled)
}

function menuOf(row: Row) {
  const addon = row.addon
  const catalog = addon.source === "catalog"
  const held = isHeld(addon)
  const own: ContextMenuItemDef[] = []
  if (props.toggleable) own.push({ label: addon.enabled ? l.value.disable : l.value.enable, icon: addon.enabled ? "lucide:circle-slash" : "lucide:circle-check", disabled: held, onSelect: () => toggle(addon) })
  if (catalog && addon.updateAvailable) own.push({ label: l.value.update, icon: "lucide:arrow-up", disabled: held, onSelect: () => update(addon) })
  own.push({ label: l.value.copyName, icon: "lucide:copy", onSelect: () => void copy(addon.name, { toast: true }) })
  if (catalog) own.push({ label: l.value.remove, icon: "lucide:trash-2", danger: true, separatorBefore: true, disabled: held, onSelect: () => void remove(addon) })
  else own.push({ label: l.value.remove, icon: "lucide:trash-2", disabled: true, disabledReason: l.value.manualHint, separatorBefore: true })
  // The menu's head says the state, so a held entry needs no reason of its own.
  const badge = stateBadge(addon)
  const subtitle = badge ? `${addon.version} · ${badge.text}` : addon.version
  return { title: addon.name, subtitle, image: addon.icon, items: joinMenus(own, props.rowMenu?.(addon)) }
}

const ui = useUi<AddonListPart>(
  "addonList",
  () => ({
    root: "flex min-w-0 flex-col gap-2",
    toolbar: "flex flex-wrap items-center justify-end gap-2",
    name: "flex min-w-0 items-center gap-2.5 transition-opacity duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    bulk: "flex flex-wrap items-center gap-1.5",
  }),
  () => props.ui,
)
</script>

<template>
  <section :class="ui.root" data-lp-addon-list>
    <div v-if="$slots.toolbar || updatable.length" :class="ui.toolbar" data-part="toolbar">
      <slot name="toolbar" />
      <LpButton v-if="updatable.length" size="sm" variant="soft" icon="lucide:arrow-up" data-lp-update-all @click="updateMany(updatable)">
        {{ fillLabel(l.updateAll, { count: updatable.length }) }}
      </LpButton>
    </div>

    <LpTable
      v-model:selected="selected"
      :columns="columns"
      :rows="rows"
      row-key="key"
      density="compact"
      :selectable="selectable"
      :loading="loading"
      :row-menu="menuOf"
      :empty-label="l.installedEmpty"
      empty-icon="lucide:package"
      :persist="persist"
    >
      <template #bulk>
        <span :class="ui.bulk" data-part="bulk">
          <LpButton v-if="pickedUpdatable.length" size="xs" variant="soft" icon="lucide:arrow-up" @click="updateMany(picked)">{{ l.updateSelected }} ({{ pickedUpdatable.length }})</LpButton>
          <template v-if="toggleable">
            <LpButton size="xs" variant="soft" icon="lucide:circle-check" @click="enableMany(picked, true)">{{ l.enableSelected }}</LpButton>
            <LpButton size="xs" variant="soft" icon="lucide:circle-slash" @click="enableMany(picked, false)">{{ l.disableSelected }}</LpButton>
          </template>
        </span>
      </template>

      <template #cell-name="{ row }">
        <span :class="[ui.name, row.addon.enabled && !addonLocked(row.addon) ? '' : 'opacity-60']" data-part="name" :data-lp-addon-state="row.addon.state || undefined">
          <LpAvatar size="sm" shape="soft" :src="row.addon.icon" :alt="row.addon.name" :fallback="addonInitials(row.addon.name)" />
          <span class="min-w-0 truncate font-medium text-ink">{{ row.addon.name }}</span>
          <LpTooltip v-if="row.addon.source === 'manual'" :content="l.manualHint">
            <LpBadge size="sm" tone="outline" :menu="false" tabindex="0" data-lp-manual>{{ l.manual }}</LpBadge>
          </LpTooltip>
          <LpBadge
            v-if="stateBadge(row.addon)"
            :key="row.addon.state"
            size="sm"
            :tone="stateBadge(row.addon)!.tone"
            :menu="false"
            class="shrink-0 animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none"
            data-lp-addon-state-badge
          >{{ stateBadge(row.addon)!.text }}</LpBadge>
        </span>
      </template>

      <template #cell-version="{ row }">
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="truncate tabular-nums" :title="row.addon.version">{{ row.addon.version || "—" }}</span>
          <LpBadge v-if="row.addon.source === 'catalog' && row.addon.updateAvailable" size="sm" tone="brand" :menu="false" :title="row.addon.updateAvailable.versionId">{{ l.updateAvailable }}</LpBadge>
        </span>
      </template>

      <template #cell-source="{ row }">
        <span class="text-muted">{{ sourceText(row.addon) }}</span>
      </template>

      <template #cell-enabled="{ row }">
        <LpSwitch
          :model-value="row.addon.enabled"
          :disabled="isHeld(row.addon)"
          :aria-label="`${l.enable} ${row.addon.name}`"
          @click.stop
          @update:model-value="(value) => toggle(row.addon, !!value)"
        />
      </template>

      <template #cell-actions="{ row }">
        <span class="flex items-center justify-end gap-1" @click.stop>
          <LpButton
            v-if="row.addon.source === 'catalog' && row.addon.updateAvailable"
            size="xs"
            variant="soft"
            icon="lucide:arrow-up"
            :loading="isBusy(row.addon)"
            :disabled="addonLocked(row.addon)"
            data-lp-addon-update
            @click="update(row.addon)"
          >{{ l.update }}</LpButton>
          <LpTooltip v-if="row.addon.source === 'catalog'" :content="l.remove" label>
            <LpButton size="xs" variant="ghost" square icon="lucide:trash-2" :disabled="isHeld(row.addon)" data-lp-addon-remove @click="remove(row.addon)" />
          </LpTooltip>
        </span>
      </template>
    </LpTable>
  </section>
</template>
