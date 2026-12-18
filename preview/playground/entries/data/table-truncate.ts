import { reactive } from "vue"
import { LpButton, LpTable } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Table · Truncating columns",
  description:
    "A column with `truncate` takes the width the other columns leave and cuts long text with an ellipsis, so a long package name, path or email no longer pushes the action column off a phone screen.\n\n- The whole value shows in a tip, only when something was cut.\n- The same column cuts in a list line and a card, with virtual rows, and after the columns are resized (drag the edge of the Path header).\n- A `#cell-*` slot is cut by the cell; an LpTruncate inside it adds the tip.",
  components: { LpTable, LpButton },
  state: () =>
    reactive({
      columns: [
        { key: "app", label: "App", truncate: true },
        { key: "path", label: "Path", truncate: true },
        { key: "actions", label: "", nowrap: true, list: false },
      ],
      rows: [
        { id: 1, app: "org.example.messenger", path: "/storage/emulated/0/Android/data/org.example.messenger/files/backups" },
        { id: 2, app: "com.example.photos.editor.pro.subscription.trial", path: "/data/app/photos" },
        { id: 3, app: "Maps", path: "/storage/emulated/0/Download/offline-maps/europe/central/2026-12" },
      ],
    }),
  template: `<div class="flex flex-col gap-6">
  <div class="w-[360px] max-w-full">
    <LpTable :columns="columns" :rows="rows" row-key="id" resizable-columns>
      <template #cell-actions><LpButton size="sm" variant="ghost">Remove</LpButton></template>
    </LpTable>
  </div>
  <div class="w-[360px] max-w-full">
    <LpTable :columns="columns" :rows="rows" row-key="id" layout="list" />
  </div>
</div>`,
} satisfies EntryDef
