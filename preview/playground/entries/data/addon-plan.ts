import { reactive } from "vue"
import { LpAddonPlan, LpButton, addonVersionKey, type AddonPlan, type AddonVersionRef } from "../../../../src"
import { addonNames, addonPlan } from "../../support/addons"
import type { EntryDef } from "../shared"

export default {
  name: "AddonPlan",
  description:
    "The install plan as a basket: what was picked, what it brings in as dependencies, the sizes and the total, and what stands in the way.\n\n- `plan` is the backend's `AddonPlan`: items (reason `selected` or `dependency`), `conflicts`, `unsatisfied` and `blocked`, each shown as a danger or warning alert naming the add-ons and the reason.\n- Names for refs the items do not cover (a blocked project, the other side of a conflict) come from `nameOf`, else the id.\n- Remove: a picked row's ✕, Delete on the focused row, or its right-click menu emit `remove`; a dependency cannot be removed by itself and says so. Rows grow in and shrink out (not under reduced motion).\n- `compact` for a sidebar; `#actions` under the summary for the Install button; `loading` dims it while the plan is worked out again.",
  components: { LpAddonPlan, LpButton },
  state: () => {
    const s = reactive({
      plan: structuredClone(addonPlan) as AddonPlan,
      names: addonNames,
      remove(ref: AddonVersionRef) {
        const key = addonVersionKey(ref)
        s.plan = {
          ...s.plan,
          items: s.plan.items.filter((i) => addonVersionKey(i.ref) !== key),
          conflicts: s.plan.conflicts.filter((c) => addonVersionKey(c.a) !== key && addonVersionKey(c.b) !== key),
        }
      },
      reset() {
        s.plan = structuredClone(addonPlan)
      },
      empty: { items: [], conflicts: [], unsatisfied: [], blocked: [] } as AddonPlan,
    })
    return s
  },
  template: `<div class="grid w-full gap-6 md:grid-cols-[minmax(0,1fr)_16rem]">
  <LpAddonPlan :plan="plan" :name-of="names" @remove="remove">
    <template #actions="{ problems, empty }">
      <span class="flex gap-2">
        <LpButton size="sm" variant="ghost" @click="reset">Reset</LpButton>
        <LpButton size="sm" variant="action" icon="lucide:download" :disabled="empty || problems > 0">Install</LpButton>
      </span>
    </template>
  </LpAddonPlan>
  <div class="flex flex-col gap-6">
    <LpAddonPlan :plan="plan" :name-of="names" compact @remove="remove" />
    <LpAddonPlan :plan="empty" compact />
  </div>
</div>`,
} satisfies EntryDef
