import { reactive } from "vue"
import { LpAddonList, addonKey, type AddonRef, type AddonVersionRef, type InstalledAddon } from "../../../../src"
import { installedAddons, stagedAddons } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonList",
  description:
    "The add-ons in place, on LpTable: a switch per add-on, its version with an Update when the catalogue has a newer one, and Remove, asked first through the kit's confirm.\n\n- A file placed by hand (`source: \"manual\"`) carries a \"Placed by hand\" badge and no Update or Remove: the catalogue did not put it there.\n- Selection (`v-model:selected`, keys from `addonKey`) brings bulk actions: Update, Enable, Disable (`@bulk-update`, `@bulk-enable`); Update all in the toolbar takes every update on offer.\n- Each row's right-click menu (Shift+F10 on the focused row): Enable / Disable, Update, Copy name, Remove, then `rowMenu`.\n- `busy` marks add-ons with work under way; their controls wait.\n- A host that cannot switch add-ons on and off passes `:toggleable=\"false\"`: no On column, no Enable / Disable anywhere.\n- `state` on an add-on, for a host that applies changes at the next start: \"pending\" (Installs at next start), \"removing\" (Removed at next start: dimmed, its Update and Remove held), \"failed\" (Failed to install).\n- `sourceLabel` names the source in the Source column and its filter (\"hangar\" → \"Hangar\").",
  components: { LpAddonList },
  state: () => {
    const s = reactive({
      addons: structuredClone(installedAddons) as InstalledAddon[],
      staged: structuredClone(stagedAddons) as InstalledAddon[],
      selected: [] as (string | number)[],
      log: "",
      sourceLabel: (addon: InstalledAddon) =>
        addon.source === "manual" ? "" : addon.ref.provider.charAt(0).toUpperCase() + addon.ref.provider.slice(1),
      find: (ref: AddonRef) => s.addons.find((a) => addonKey(a.ref) === addonKey(ref)),
      toggle(ref: AddonRef, enabled: boolean) {
        const a = s.find(ref)
        if (a) a.enabled = enabled
      },
      update(ref: AddonRef, to: AddonVersionRef) {
        const a = s.find(ref)
        if (a) {
          a.version = to.versionId
          a.updateAvailable = undefined
        }
        s.log = `updated ${a?.name}`
      },
      remove(ref: AddonRef) {
        s.addons = s.addons.filter((a) => addonKey(a.ref) !== addonKey(ref))
        s.log = `removed ${ref.id}`
      },
      // The host removes at the next start: the row stays, marked as going.
      stage(ref: AddonRef) {
        const a = s.staged.find((x) => addonKey(x.ref) === addonKey(ref))
        if (a) a.state = "removing"
        s.log = `${a?.name} goes at the next start`
      },
      stageUpdate(ref: AddonRef, to: AddonVersionRef) {
        const a = s.staged.find((x) => addonKey(x.ref) === addonKey(ref))
        if (a) {
          a.version = to.versionId
          a.updateAvailable = undefined
          a.state = "pending"
        }
        s.log = `${a?.name} updates at the next start`
      },
    })
    return s
  },
  template: `<div class="flex w-full flex-col gap-4">
  <LpAddonList
    v-model:selected="selected"
    :addons="addons"
    @toggle="toggle"
    @update="update"
    @remove="remove"
    @bulk-update="(items) => items.forEach((i) => update(i.ref, i.to))"
    @bulk-enable="(refs, on) => refs.forEach((r) => toggle(r, on))"
  />
  <p class="text-xs text-muted">A host that applies changes at the next start and cannot switch add-ons off:</p>
  <LpAddonList
    :addons="staged"
    :toggleable="false"
    :selectable="false"
    :source-label="sourceLabel"
    @update="stageUpdate"
    @remove="stage"
    @bulk-update="(items) => items.forEach((i) => stageUpdate(i.ref, i.to))"
  />
  <p class="text-xs text-muted">{{ log || "Toggle, update, remove, or select rows for bulk actions." }}</p>
</div>`,
} satisfies EntryDef
