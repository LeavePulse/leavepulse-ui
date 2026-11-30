import { reactive } from "vue"
import { LpAutocomplete } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import avatarSunny from "../../../assets/avatar-sunny.png"
import type { EntryDef } from "../shared"

export default {
  name: "Autocomplete",
  description:
    "Free-text field that suggests as you type but never forces a choice — the typed text is the model. Unlike Select, you can submit a value that isn't in the list. Supports client filtering, server-side suggestions, and the same pattern/restrict as Input. Options can carry an image; `selected` shows what an id-like value stands for (picture, name, muted hint) inside the field instead of the raw value.",
  components: { LpAutocomplete },
  state: () => {
    const people = [
      { value: "1090027634693525664", label: "Sunny", description: "@sunnyxoo.", image: avatarSunny },
      { value: "770091071811092481", label: "THÉROËR", description: "@theroer", image: avatarSample },
    ]
    return reactive({
      value: "",
      frameworks: ["Vue", "React", "Svelte", "Solid", "Angular", "Qwik", "Preact"],
      person: people[0]!.value,
      people,
      get picked() {
        const p = people.find((o) => o.value === this.person)
        return p ? { label: p.label, hint: p.description, image: p.image } : null
      },
    })
  },
  template: `<div class="flex w-72 flex-col gap-3">
  <LpAutocomplete
    v-model="value"
    :options="frameworks"
    icon="lucide:search"
    clearable
    placeholder="Type a framework…"
  />
  <p class="text-xs text-muted">Value: {{ value || "—" }} (free text, not limited to the list)</p>
  <LpAutocomplete
    v-model="person"
    :options="people"
    :selected="picked"
    icon="lucide:search"
    :min-chars="0"
    clearable
    placeholder="Name or ID"
  />
  <p class="text-xs text-muted">The model is an id; the field shows who it is. Focus to search again by name.</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-1.5">
  <LpAutocomplete :model-value="tQuery" :options="frameworks" icon="lucide:search" />
  <div class="flex flex-col rounded-control border border-line bg-surface-overlay p-1 text-sm shadow-panel">
    <span v-for="(f, i) in ['Svelte', 'Solid']" :key="f" class="rounded-inner px-2.5 py-1 transition-colors duration-300" :class="i === tRow ? 'bg-brand-soft text-brand' : 'text-ink'">{{ f }}</span>
  </div>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tQuery: "Sv", tRow: 0 }, { tQuery: "So", tRow: 1 }, { tQuery: "S", tRow: 0 }] },
} satisfies EntryDef
