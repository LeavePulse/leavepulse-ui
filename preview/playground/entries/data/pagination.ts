import { reactive } from "vue"
import { confirm, LpButton, LpConfirmDialog, LpPagination, LpSwitch, LpTable } from "../../../../src"
import { ConfigScope } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Pagination",
  description:
    "Windowed page navigator (prev/next + ellipses). v-model:page (1-based); size it via total+pageSize or pageCount. Pairs with Table. Below it: every built-in string in the kit comes from a label scope, so `provideLpConfig({ labels })` at the app root translates them all at once; a component's own `labels` prop still wins.",
  components: { LpPagination, LpTable, LpConfirmDialog, LpButton, LpSwitch, ConfigScope },
  state: () =>
    reactive({
      page: 4,
      german: true,
      ask: false,
      germanLabels: {
        table: { empty: "Noch nichts hier" },
        confirm: { confirm: "Best\u00e4tigen", cancel: "Abbrechen" },
        pagination: { previous: "Zur\u00fcck", next: "Weiter", nav: "Seiten" },
      },
      columns: [{ key: "name", label: "Name" }],
    }),
  template: `<div class="flex w-full max-w-md flex-col items-center gap-3">
  <LpPagination v-model:page="page" :total="240" :page-size="10" />
  <p class="text-xs text-muted">Page {{ page }} of 24</p>

  <div class="mt-4 flex w-full flex-col gap-3 border-t border-line pt-4">
    <LpSwitch v-model="german" label="German labels via provideLpConfig" />
    <ConfigScope :labels="german ? germanLabels : undefined">
      <div class="flex flex-col gap-3">
        <LpTable :columns="columns" :rows="[]" />
        <LpButton class="self-start" variant="outline" @click="ask = true">Open a confirm dialog</LpButton>
        <LpConfirmDialog v-model:open="ask" title="Publish the page?" />
      </div>
    </ConfigScope>
  </div>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-2">
  <LpPagination :page="tPage" :total="240" :page-size="10" :siblings="0" />
  <p class="text-xs text-muted">Page {{ tPage }} of 24</p>
</div>`,
  thumbLoop: { every: 1400, frames: [{ tPage: 4 }, { tPage: 5 }, { tPage: 6 }, { tPage: 7 }, { tPage: 6 }, { tPage: 5 }] }
} satisfies EntryDef
