import { computed, reactive, toRefs } from "vue"
import { KIT_LOCALES, LpConsoleInput, LpDateRangePicker, LpLocaleSelect, LpPagination, LpSelect, LpTimeline } from "../../../../src"
import { ConfigScope } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Languages",
  description:
    "The kit's own words in English (the components' defaults) and five packs: Ukrainian, Russian, Polish, German and Spanish. `lpConfig({ labels: ru })` (or LpApp's `config`) translates every component at once.\n\n- `KIT_LOCALES` lists the packs with each language's own name; LpLocaleSelect picks from it.\n- `extendLocale(ru, { table: { empty: \"Серверов нет\" } })` changes a few labels; `defineLocale({...})` types a whole new pack so none is missing.\n- Dates and numbers follow the locale too (reka's ConfigProvider, then the browser).",
  components: { ConfigScope, LpConsoleInput, LpDateRangePicker, LpLocaleSelect, LpPagination, LpSelect, LpTimeline },
  state: () => {
    const s = reactive({ lang: "ru", page: 3, pick: undefined as string | undefined })
    const labels = computed(() => KIT_LOCALES[s.lang as keyof typeof KIT_LOCALES]?.labels)
    return reactive({ ...toRefs(s), labels })
  },
  template: `<div class="flex w-[30rem] max-w-full flex-col gap-4">
  <LpLocaleSelect v-model="lang" class="w-56" aria-label="Language" />
  <ConfigScope :labels="labels">
    <div class="flex flex-col gap-4 rounded-card border border-line p-4">
      <LpSelect v-model="pick" :options="[{ value: 'a', label: 'survival-01' }, { value: 'b', label: 'creative-02' }]" searchable clearable />
      <LpDateRangePicker />
      <LpPagination v-model:page="page" :total="240" :page-size="20" />
      <LpConsoleInput />
      <LpTimeline :items="[{ id: 1, title: 'Deployed', time: new Date(Date.now() - 4 * 60000), tone: 'success' }]" pending="…" />
    </div>
  </ConfigScope>
</div>`,
  thumbState: false,
  thumb: `<div class="flex flex-col items-center gap-1 text-sm"><span>Русский · Polski · Deutsch</span><span class="text-muted">Español · Українська</span></div>`,
} satisfies EntryDef
