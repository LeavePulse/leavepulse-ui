import { reactive } from "vue"
import { LpButton, LpFormField, LpInput, LpRepeater, LpSelect } from "../../../../src"
import { repeaterHttps, repeaterQuery } from "../../support/forms"
import type { EntryDef } from "../shared"

export default {
  name: "Repeater",
  description: "Repeatable form rows with stable identity, add/remove controls and a slot for each row. Ports and volumes use the same list shell; their fields and validation stay in the application. itemKey preserves identity across immutable reloads; without one, unsaved rows keep their identity without adding keys to your data.",
  components: { LpRepeater, LpInput, LpSelect, LpFormField, LpButton },
  state: () => reactive({
    ports: [{ container: "443", host: "8443", bind: "", proto: "tcp" }],
    volumes: [{ name: "data", mount: "/var/lib/app" }],
    emptyPort: () => ({ container: "", host: "", bind: "", proto: "tcp" }),
    emptyVolume: () => ({ name: "", mount: "" }),
    locked: false,
  }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-6">
  <LpRepeater v-model="ports" :create-item="emptyPort" label="Ports" :disabled="locked">
    <template #default="{ item, disabled }">
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <LpInput v-model="item.container" label="Container" inputmode="numeric" :disabled="disabled" />
        <LpInput v-model="item.host" label="Host" inputmode="numeric" :disabled="disabled" />
        <LpInput v-model="item.bind" label="Bind address" :disabled="disabled" />
        <LpFormField label="Protocol"><LpSelect v-model="item.proto" :options="[{value:'tcp',label:'TCP'},{value:'udp',label:'UDP'}]" :disabled="disabled" /></LpFormField>
      </div>
    </template>
  </LpRepeater>
  <LpRepeater v-model="volumes" :create-item="emptyVolume" label="Volumes" :disabled="locked">
    <template #default="{ item, disabled }">
      <div class="grid grid-cols-2 gap-2">
        <LpInput v-model="item.name" label="Name" :disabled="disabled" />
        <LpInput v-model="item.mount" label="Mount path" :disabled="disabled" />
      </div>
    </template>
  </LpRepeater>
  <LpButton variant="outline" @click="locked = !locked">{{ locked ? 'Unlock' : 'Lock' }} lists</LpButton>
</div>`,
  thumb: `<div class="w-64">
  <LpRepeater :model-value="tPorts" :create-item="emptyPort" label="Ports">
    <template #default="{ item }">
      <div class="grid grid-cols-2 gap-2">
        <LpInput :model-value="item.container" size="sm" aria-label="Container port" />
        <LpInput :model-value="item.host" size="sm" aria-label="Host port" />
      </div>
    </template>
  </LpRepeater>
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [{ tPorts: [repeaterHttps] }, { tPorts: [repeaterHttps, repeaterQuery] }, { tPorts: [repeaterQuery] }],
  },
} satisfies EntryDef
