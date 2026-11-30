import { reactive } from "vue"
import { LpCard, LpDataList, LpQuota, LpRelativeTime, LpStatus, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "A service summary",
  description: "Compose a service card from its existing pieces. DataList owns labels and values, its slots hold status and relative time, and Quota describes storage. The address uses DataList's built-in copy action.",
  related: [
    { id: "card", description: "The surface around a group of related information." },
    { id: "data-list", description: "Label/value layout, responsive stacking, empty values and copy actions." },
    { id: "status", description: "A named service state with consistent wording and tone." },
    { id: "relative-time", description: "A timestamp that stays current as the card remains open." },
    { id: "quota", description: "Storage consumption and the remaining allowance." },
    { id: "copy-button", description: "A reusable copy action; DataList already supplies it for copyable values." },
  ],
  components: { LpCard, LpDataList, LpStatus, LpRelativeTime, LpQuota, LpSwitch },
  state: () => reactive({ online: true, deployed: Date.now() - 5 * 60_000 }),
  template: `<div class="flex w-full max-w-md flex-col gap-4">
  <LpSwitch v-model="online" label="Service online" />
  <LpCard class="flex flex-col gap-4">
    <h2 class="text-base font-semibold">api-gateway</h2>
    <LpDataList divided :items="[
      { key: 'state', label: 'Status' },
      { label: 'Address', value: 'api.leavepulse.net:443', mono: true, copyable: true },
      { key: 'deploy', label: 'Deployed' },
    ]">
      <template #value-state><LpStatus :state="online ? 'online' : 'offline'" /></template>
      <template #value-deploy><LpRelativeTime :date="deployed" /></template>
    </LpDataList>
    <LpQuota :used="72" :limit="100" label="Storage" unit="GB" />
  </LpCard>
</div>`,
  thumb: `<LpCard class="w-64 space-y-3"><div class="flex justify-between text-sm"><span>api-gateway</span><LpStatus state="online" /></div><LpQuota :used="72" :limit="100" label="Storage" unit="GB" /></LpCard>`,
} satisfies EntryDef
