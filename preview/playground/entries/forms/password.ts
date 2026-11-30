import { reactive } from "vue"
import { LpPasswordInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "PasswordInput",
  description:
    "Password field with show/hide toggle. `size` (sm/md/lg) as on LpInput; the toggle's names go through `labels` (scope \"passwordInput\").",
  components: { LpPasswordInput },
  state: () => reactive({ value: "" }),
  template: `<div class="flex w-72 flex-col gap-2">
  <LpPasswordInput v-model="value" size="sm" placeholder="sm" />
  <LpPasswordInput v-model="value" placeholder="md (default)" />
  <LpPasswordInput v-model="value" size="lg" placeholder="lg" />
</div>`,
  thumb: `<div class="w-64">
  <LpPasswordInput model-value="correct-horse" />
</div>`,
} satisfies EntryDef
