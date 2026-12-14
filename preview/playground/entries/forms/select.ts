import { reactive } from "vue"
import { LpSelect } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import avatarSunny from "../../../assets/avatar-sunny.png"
import { selectOpts } from "../shared"
import type { EntryDef } from "../shared"

export default {
  name: "Select",
  description:
    "Searchable or multiple select on reka-ui.\n\n- Options: values may be string OR number; an option can carry an `image` or `icon` and be `disabled`.\n- Trigger: shows the pick with its picture and a muted hint; `multiple` shows chips that collapse to \"+N\" when the row is full, and `@change` carries the value just toggled.\n- Server-side search: v-model:searchTerm + :loading; a pick stays named after it drops out of the results (remembered for the session, or told through `selected`).\n- Placeholder and list texts come from the `select` labels.\n\nOptions take a `group` heading (listed under it, groups in first-seen order). `load(query, signal)` fetches the options as the list opens and as you type, earlier requests aborted, picks keeping their names. Above 300 options only the ones in view render (`virtual`). `creatable` offers what was typed as a new option and emits `create`.\n\nSearch matches every word in an option's label, description or `keywords` (never shown), ignoring case and accents (\"е\" finds \"ё\"): type \"German\", \"allemand\" or \"de\" below. `optionMatches(option, query)` is the same test for an app's own list.",
  components: { LpSelect },
  state: () => reactive({
    people: [
      { value: "1090027634693525664", label: "Sunny", description: "@sunnyxoo.", image: avatarSunny },
      { value: "770091071811092481", label: "THÉROËR", description: "@theroer", image: avatarSample },
      { value: "3", label: "Ada", description: "@ada", icon: "lucide:user" },
      { value: "4", label: "Grace", description: "@grace", icon: "lucide:user" },
      { value: "5", label: "Linus", description: "@linus", icon: "lucide:user", disabled: true },
    ],
    languages: [
      { value: "uk", label: "Українська", description: "Ukrainian", keywords: ["uk", "ukrainska"] },
      { value: "de", label: "Deutsch", description: "German", keywords: ["de", "allemand"] },
      { value: "pl", label: "Polski", description: "Polish", keywords: ["pl", "polonais"] },
      { value: "es", label: "Español", description: "Spanish", keywords: ["es", "castellano"] },
    ],
    language: undefined,
    person: "1090027634693525664",
    team: ["1090027634693525664", "770091071811092481", "3"],
    toggled: "",
    value: undefined,
    options: selectOpts,
    pageSize: 30,
    sizes: [
      { value: 20, label: "20" },
      { value: 30, label: "30" },
      { value: 50, label: "50" },
    ],
    remoteValue: undefined,
    remoteTerm: "",
    get remoteOptions() {
      const q = this.remoteTerm.trim().toLowerCase()
      return q ? selectOpts.filter((o) => o.label.toLowerCase().includes(q)) : selectOpts
    },
  }),
  template: `<div class="flex w-72 flex-col gap-3">
  <LpSelect v-model="person" :options="people" searchable />
  <LpSelect v-model="team" :options="people" multiple clearable @change="toggled = $event" />
  <p class="text-xs text-muted">last toggled: {{ toggled || "\u2014" }}</p>
  <LpSelect v-model="value" :options="options" searchable clearable placeholder="Pick a region" />
  <LpSelect v-model="language" :options="languages" searchable clearable placeholder="Language (try German or allemand)" />
  <LpSelect v-model="pageSize" :options="sizes" />
  <p class="text-xs text-muted">numeric value: {{ pageSize }} ({{ typeof pageSize }})</p>
  <LpSelect
    v-model="remoteValue"
    v-model:search-term="remoteTerm"
    :options="remoteOptions"
    placeholder="Server-side search"
    search-placeholder="Type to query…"
  />
  <p class="text-xs text-muted">searchTerm: "{{ remoteTerm }}" (pick, then search for something else: the pick keeps its name)</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpSelect :model-value="tPerson" :options="people" />
  <LpSelect :model-value="tTeam" :options="people" multiple />
</div>`,
  thumbLoop: {
    every: 2000,
    frames: [
      { tPerson: "1090027634693525664", tTeam: ["1090027634693525664", "770091071811092481", "3"] },
      { tPerson: "770091071811092481", tTeam: ["1090027634693525664", "770091071811092481"] },
      { tPerson: "4", tTeam: ["770091071811092481", "3", "4"] },
    ],
  },
} satisfies EntryDef
