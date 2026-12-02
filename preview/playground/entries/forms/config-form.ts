import { reactive } from "vue"
import { LpButton, LpConfigForm, configFieldId, type ConfigField } from "../../../../src"
import { configCatalog } from "../../support/configCatalog"
import type { EntryDef } from "../shared"

export default {
  name: "Config form",
  description:
    "A structured editor for a configuration file (server.properties, YAML, TOML) described by field descriptors: each key gets the kit control its type calls for, inside LpFormField.\n\n- Types: `bool` → LpSwitch, `int`/`float` → LpNumberField (min, max, step), `enum` → LpSegmented for up to four short choices, LpSelect above that, searchable with a virtual list above 30 or with `search` (fetched as typed), `string` → LpInput with `pattern`, `list` → LpTagsInput, `map` → LpRepeater of key and value rows, `raw` → monospace text. A value its type cannot read (\"lots\" for an int) gets the raw box, so nothing in the file is lost.\n- Fields are named by `path` (segments, since a YAML key may hold a dot). `v-model:values` is the changed values only, keyed by `configFieldId(path)`; `change(path, value)` and `reset(path)` say each edit.\n- Per field: the raw key in monospace, Modified and a reset button when the value is not the default, Applies now / At next start, a managed badge (read-only, with the reason and a link), an In force warning when the running value differs, and the description's source and licence (with a Machine translation mark whose tip shows the original).\n- Sections fold (LpDisclosure); the filter matches key, name and description and marks the matches; \"/\" goes to it. Right-click a row (or Shift+F10 inside it): Copy key, Copy value, Reset to default, Open where it is set.\n- A thousand keys stay quick: closed sections render nothing, long ones render as they scroll near.",
  components: { LpConfigForm, LpButton },
  state: () => {
    const state = reactive({
      fields: configCatalog() as ConfigField[],
      values: {} as Record<string, unknown>,
      filter: "",
      locked: false,
      log: [] as string[],
      note: (line: string) => {
        state.log = [line, ...state.log].slice(0, 6)
      },
      // "Saving" writes the edits into the file's values: the form drops them from its record by itself.
      save: () => {
        state.fields = state.fields.map((field) => {
          const id = configFieldId(field.path)
          return id in state.values ? { ...field, value: state.values[id] } : field
        })
      },
    })
    return state
  },
  template: `<div class="flex w-full max-w-3xl flex-col gap-4">
  <LpConfigForm
    v-model:values="values"
    v-model:filter="filter"
    :fields="fields"
    :disabled="locked"
    @change="(path, value) => note('change ' + path.join('.') + ' = ' + JSON.stringify(value))"
    @reset="(path) => note('reset ' + path.join('.'))"
  />
  <div class="flex flex-wrap items-center gap-2">
    <LpButton :disabled="!Object.keys(values).length" @click="save">Save {{ Object.keys(values).length }} change(s)</LpButton>
    <LpButton variant="outline" @click="locked = !locked">{{ locked ? 'Unlock' : 'Lock' }} the form</LpButton>
  </div>
  <pre class="max-h-48 overflow-auto rounded-control bg-surface-soft p-3 text-xs text-muted">{{ JSON.stringify(values, null, 2) }}
{{ log.join('\\n') }}</pre>
</div>`,
  thumb: `<div class="w-80">
  <LpConfigForm :fields="fields.slice(0, 3)" default-open="all" />
</div>`,
} satisfies EntryDef
