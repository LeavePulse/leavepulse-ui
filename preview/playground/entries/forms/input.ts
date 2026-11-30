import { reactive } from "vue"
import { LpIcon, LpInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Input",
  description:
    "Text field with sizes and invalid state. Optional `label`/`hint`/`error` wrap it in a form field; `icon` (or the `leading`/`trailing` slots) adorn it. `pattern`/`restrict` validate or hard-block input; exposes `focus()`/`select()`/`blur()` for imperative focus (e.g. Enter → next field).\n\n`prefix`/`suffix` attach fixed text inside the border (\"https://\", \"MB\"); the `#prefix`/`#suffix` slots take a select or a button. `counter` shows n/max from `maxlength`, turning warning in the last tenth and danger at the limit.",
  components: { LpInput, LpIcon },
  state: () =>
    reactive({
      subdomain: "survival",
      motd: "Welcome to the survival server",
    value: "",
    email: "",
    digits: "",
    // pattern = validate (won't block typing); restrict = block bad chars.
    emailPattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
    digitsOnly: /[0-9]/,
  }),
  template: `<div class="flex w-72 flex-col gap-3">
  <LpInput v-model="subdomain" label="Address" prefix="https://" suffix=".leavepulse.net" placeholder="my-server" />
  <LpInput v-model="motd" label="MOTD" counter maxlength="60" placeholder="Welcome!" />
  <LpInput v-model="value" label="Email" icon="lucide:mail" placeholder="you@example.com" />
  <LpInput v-model="value" label="Password" hint="At least 8 characters." placeholder="••••••••" />
  <LpInput v-model="value" label="Username" error="Already taken" placeholder="taken" />
  <LpInput
    v-model="email"
    label="Email (pattern)"
    :pattern="emailPattern"
    hint="Turns red until it's a valid email — typing is never blocked."
    placeholder="you@example.com"
  />
  <LpInput
    v-model="digits"
    label="PIN (restrict)"
    :restrict="digitsOnly"
    inputmode="numeric"
    hint="Only digits can be typed or pasted."
    placeholder="0000"
  />
  <LpInput v-model="value" placeholder="Search…">
    <template #leading><LpIcon name="lucide:search" :size="15" /></template>
  </LpInput>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpInput model-value="ada@example.com" label="Email" icon="lucide:mail" />
  <LpInput model-value="admin" error="Already taken" />
</div>`,
} satisfies EntryDef
