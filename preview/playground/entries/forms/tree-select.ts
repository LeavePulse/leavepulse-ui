import { reactive } from "vue"
import { LpTreeSelect } from "../../../../src"
import type { EntryDef } from "../shared"

const regions = [
  { value: "eu", label: "Europe", icon: "lucide:globe", children: [
    { value: "eu-de", label: "Germany", children: [{ value: "fra-1", label: "fra-1" }, { value: "fra-2", label: "fra-2" }] },
    { value: "eu-pl", label: "Poland", children: [{ value: "waw-1", label: "waw-1" }] },
  ] },
  { value: "us", label: "Americas", icon: "lucide:globe", children: [
    { value: "nyc-1", label: "nyc-1" },
    { value: "dal-1", label: "dal-1 (full)", disabled: true },
  ] },
]
const perms = [
  { value: "console", label: "console", children: [{ value: "console.read", label: "read" }, { value: "console.write", label: "write" }] },
  { value: "files", label: "files", children: [{ value: "files.read", label: "read" }, { value: "files.write", label: "write" }, { value: "files.delete", label: "delete" }] },
]

export default {
  name: "Tree select",
  description:
    "A pick from a tree: region then node, a permission node, a category path. The trigger shows the pick as its path (\"Europe › Germany › fra-1\"), or the count with `multiple`.\n\n- Only leaves are choosable unless `branches`; a branch opens instead. Disabled nodes stay visible.\n- The search box filters to matches and the way to them.\n- A tree to the keyboard: ↑ ↓ move, → opens or goes in, ← closes or goes up, Enter or Space picks; it opens on the current pick.",
  components: { LpTreeSelect },
  state: () => reactive({ node: "fra-2", picks: ["console.read"], regions, perms }),
  template: `<div class="flex w-80 flex-col gap-4">
  <LpTreeSelect v-model="node" :items="regions" aria-label="Node" />
  <LpTreeSelect v-model="picks" :items="perms" multiple aria-label="Permissions" />
  <p class="text-xs text-muted">{{ node }} · {{ picks.join(", ") }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-control border border-line bg-surface-raised p-1 text-xs shadow-panel">
  <div class="px-2 py-1">▾ Europe</div><div class="px-2 py-1 ps-6">▾ Germany</div><div class="rounded-inner bg-brand-soft px-2 py-1 ps-10">fra-2 ✓</div><div class="px-2 py-1 ps-10">fra-1</div><div class="px-2 py-1">▸ Americas</div>
</div>`,
} satisfies EntryDef
