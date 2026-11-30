import { reactive } from "vue"
import { LpPasswordInput, LpPasswordStrength } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "PasswordStrength",
  description:
    "How strong the password being typed reads: four segments filling and changing colour, the level's word, and with `checklist` the rules ticking off as they are met. Sits under any password field. The rules are a table: the defaults ask for `minLength`, mixed case, a number and a symbol, and `rules` replaces them with the app's own (`{ id, label, test }`); the score, word and checklist all follow from those rows. Shorter than the minimum is weak whatever else it has; length well past it scores on its own. `passwordStrength()` is the same arithmetic for a server-side check or a submit guard. A screen reader hears the level when it changes.",
  components: { LpPasswordInput, LpPasswordStrength },
  state: () => reactive({ value: "", pin: "" }),
  template: `<div class="flex w-80 flex-col gap-6">
  <div class="flex flex-col gap-2">
    <LpPasswordInput v-model="value" label="New password" />
    <LpPasswordStrength :value="value" checklist />
  </div>
  <div class="flex flex-col gap-2">
    <LpPasswordInput v-model="pin" label="PIN (own rules)" />
    <LpPasswordStrength :value="pin" :min-length="6" checklist :rules="[
      { id: 'digits', label: 'Digits only', test: (v) => /^\\d+$/.test(v) },
      { id: 'six', label: 'Exactly six', test: (v) => v.length === 6 },
      { id: 'run', label: 'Not 123456', test: (v) => v !== '123456' },
    ]" />
  </div>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpPasswordInput :model-value="tPw" />
  <LpPasswordStrength :value="tPw" />
</div>`,
  thumbLoop: { every: 1100, frames: [{ tPw: "abc" }, { tPw: "abcdefgh" }, { tPw: "abcdEFGH" }, { tPw: "abcdEF1!" }] },
} satisfies EntryDef
