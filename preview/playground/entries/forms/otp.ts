import { reactive } from "vue"
import { LpOtpInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "OtpInput",
  description:
    "One-time-code (TOTP, 2FA) input: a row of cells with auto-advance, backspace (a phone's on-screen one too) and full-code paste.\n\n- Model: v-model is the joined string; @complete fires it once every cell is filled.\n- Options: digits only by default; `length`, `mask`, `alphanumeric`, `invalid`.\n- Alphanumeric codes are capitalised as typed and open a phone's keyboard in capitals (`:uppercase=\"false\"` for a case-sensitive code).\n- `group` draws a separator every N cells.\n- The cells shrink with a narrow container instead of overflowing it (the 300px box).\n- `label` and `hint` name it as LpInput's do; the cells are one named group for a screen reader.\n- Motion: a digit rises into its cell as the cell swells; the caret breathes. `v-model:status`: \"success\" slides the cells together and fuses them (goo) into a \"✓ Verified\" capsule; \"error\" shivers the row and drains the code out. Here 123456 is the right code.",
  components: { LpOtpInput },
  state: () => reactive({ code: "", done: "", backup: "", status: "idle" as "idle" | "success" | "error" }),
  template: `<div class="flex flex-col gap-3">
  <LpOtpInput v-model="code" v-model:status="status" label="Code from the app" hint="It changes every 30 seconds" :group="3" @complete="done = $event; status = $event === '123456' ? 'success' : 'error'" />
  <p class="text-xs text-muted">Code: {{ code || "—" }}</p>
  <p v-if="done" class="text-xs text-action">Completed: {{ done }} <button v-if="status === 'success'" type="button" class="underline" @click="status = 'idle'; code = ''">again</button></p>
  <div class="w-[300px] rounded-control border border-dashed border-line p-2">
    <LpOtpInput v-model="backup" :length="8" :group="4" alphanumeric />
  </div>
  <p class="text-xs text-muted">Backup code: {{ backup || "—" }}</p>
</div>`,
  thumb: `<LpOtpInput :model-value="tCode" :group="3" />`,
  thumbLoop: { every: 1400, frames: [{ tCode: "482913" }, { tCode: "" }, { tCode: "48" }, { tCode: "4829" }] },
} satisfies EntryDef
