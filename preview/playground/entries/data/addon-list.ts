import { reactive } from "vue"
import { LpAddonList, addonKey, type AddonRef, type AddonVersionRef, type InstalledAddon } from "../../../../src"
import { installedAddons } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonList",
  description:
    "The add-ons in place, on LpTable: a switch per add-on, its version with an Update when the catalogue has a newer one, and Remove, asked first through the kit's confirm.\n\n- A file placed by hand (`source: \"manual\"`) carries a \"Placed by hand\" badge and no Update or Remove: the catalogue did not put it there.\n- Selection (`v-model:selected`, keys from `addonKey`) brings bulk actions: Update, Enable, Disable (`@bulk-update`, `@bulk-enable`); Update all in the toolbar takes every update on offer.\n- Each row's right-click menu (Shift+F10 on the focused row): Enable / Disable, Update, Copy name, Remove, then `rowMenu`.\n- `busy` marks add-ons with work under way; their controls wait.",
  components: { LpAddonList },
  state: () => {
    const s = reactive({
      addons: structuredClone(installedAddons) as InstalledAddon[],
      selected: [] as (string | number)[],
      log: "",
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
    })
    return s
  },
  template: `<div class="flex w-full flex-col gap-2">
  <LpAddonList
    v-model:selected="selected"
    :addons="addons"
    @toggle="toggle"
    @update="update"
    @remove="remove"
    @bulk-update="(items) => items.forEach((i) => update(i.ref, i.to))"
    @bulk-enable="(refs, on) => refs.forEach((r) => toggle(r, on))"
  />
  <p class="text-xs text-muted">{{ log || "Toggle, update, remove, or select rows for bulk actions." }}</p>
</div>`,
} satisfies EntryDef
