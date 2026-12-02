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
  addonsByKey,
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
    /** The app's own right-click entries for a row. */
    rowMenu?: (addon: InstalledAddon) => ContextMenuItemDef[]
    /** Remember sorting, columns and layout under this key (LpTable `persist`). */
    persist?: string
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, toolbar, name, bulk. */
    ui?: UiOverrides<AddonListPart>
  }>(),
  { addons: () => [], busy: () => [], selectable: true, confirmRemove: true },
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

const rows = computed<Row[]>(() =>
  props.addons.map((addon) => ({
    key: addonKey(addon.ref),
    name: addon.name,
    version: addon.version,
    source: addon.source,
    enabled: addon.enabled,
    addon,
  })),
)

const busyKeys = computed(() => new Set(props.busy.map(addonKey)))
const isBusy = (addon: InstalledAddon) => busyKeys.value.has(addonKey(addon.ref))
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
    valueLabel: (value) => (value === "manual" ? l.value.manual : l.value.catalogue),
  },
  { key: "enabled", label: l.value.enabled, width: "4.5rem", align: "center", alwaysVisible: true },
  { key: "actions", label: "", width: "7rem", align: "right", alwaysVisible: true },
])

function toggle(addon: InstalledAddon, value?: boolean) {
  if (isBusy(addon)) return
  emit("toggle", addon.ref, value ?? !addon.enabled)
}

function update(addon: InstalledAddon) {
  if (addon.source !== "catalog" || !addon.updateAvailable || isBusy(addon)) return
  emit("update", addon.ref, addon.updateAvailable)
}

async function remove(addon: InstalledAddon) {
  if (addon.source !== "catalog" || isBusy(addon)) return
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
  const refs = list.filter((a) => a.enabled !== enabled).map((a) => a.ref)
  if (refs.length) emit("bulkEnable", refs, enabled)
}

function menuOf(row: Row) {
  const addon = row.addon
  const catalog = addon.source === "catalog"
  const own: ContextMenuItemDef[] = [
    { label: addon.enabled ? l.value.disable : l.value.enable, icon: addon.enabled ? "lucide:circle-slash" : "lucide:circle-check", disabled: isBusy(addon), onSelect: () => toggle(addon) },
  ]
  if (catalog && addon.updateAvailable) own.push({ label: l.value.update, icon: "lucide:arrow-up", disabled: isBusy(addon), onSelect: () => update(addon) })
  own.push({ label: l.value.copyName, icon: "lucide:copy", onSelect: () => void copy(addon.name, { toast: true }) })
  if (catalog) own.push({ label: l.value.remove, icon: "lucide:trash-2", danger: true, separatorBefore: true, disabled: isBusy(addon), onSelect: () => void remove(addon) })
  else own.push({ label: l.value.remove, icon: "lucide:trash-2", disabled: true, disabledReason: l.value.manualHint, separatorBefore: true })
  return { title: addon.name, subtitle: addon.version, image: addon.icon, items: joinMenus(own, props.rowMenu?.(addon)) }
}

const ui = useUi<AddonListPart>(
  "addonList",
  () => ({
    root: "flex min-w-0 flex-col gap-2",
    toolbar: "flex flex-wrap items-center justify-end gap-2",
    name: "flex min-w-0 items-center gap-2.5",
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
          <LpButton size="xs" variant="soft" icon="lucide:circle-check" @click="enableMany(picked, true)">{{ l.enableSelected }}</LpButton>
          <LpButton size="xs" variant="soft" icon="lucide:circle-slash" @click="enableMany(picked, false)">{{ l.disableSelected }}</LpButton>
        </span>
      </template>

      <template #cell-name="{ row }">
        <span :class="[ui.name, row.addon.enabled ? '' : 'opacity-60']" data-part="name">
          <LpAvatar size="sm" shape="soft" :src="row.addon.icon" :alt="row.addon.name" :fallback="addonInitials(row.addon.name)" />
          <span class="min-w-0 truncate font-medium text-ink">{{ row.addon.name }}</span>
          <LpTooltip v-if="row.addon.source === 'manual'" :content="l.manualHint">
            <LpBadge size="sm" tone="outline" :menu="false" tabindex="0" data-lp-manual>{{ l.manual }}</LpBadge>
          </LpTooltip>
        </span>
      </template>

      <template #cell-version="{ row }">
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="truncate tabular-nums" :title="row.addon.version">{{ row.addon.version || "—" }}</span>
          <LpBadge v-if="row.addon.source === 'catalog' && row.addon.updateAvailable" size="sm" tone="brand" :menu="false" :title="row.addon.updateAvailable.versionId">{{ l.updateAvailable }}</LpBadge>
        </span>
      </template>

      <template #cell-source="{ row }">
        <span class="text-muted">{{ row.addon.source === "manual" ? l.manual : row.addon.ref.provider }}</span>
      </template>

      <template #cell-enabled="{ row }">
        <LpSwitch
          :model-value="row.addon.enabled"
          :disabled="isBusy(row.addon)"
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
            data-lp-addon-update
            @click="update(row.addon)"
          >{{ l.update }}</LpButton>
          <LpTooltip v-if="row.addon.source === 'catalog'" :content="l.remove" label>
            <LpButton size="xs" variant="ghost" square icon="lucide:trash-2" :disabled="isBusy(row.addon)" data-lp-addon-remove @click="remove(row.addon)" />
          </LpTooltip>
        </span>
      </template>
    </LpTable>
  </section>
</template>
